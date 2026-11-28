from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException


class ErrorDetail(BaseModel):
    code: str
    message: str
    request_id: str


class ApiError(BaseModel):
    error: ErrorDetail


def response(
    status: int, code: str, message: str, headers: dict[str, str] | None = None
) -> JSONResponse:
    request_id = str(uuid4())
    return JSONResponse(
        ApiError(
            error=ErrorDetail(code=code, message=message, request_id=request_id)
        ).model_dump(),
        status_code=status,
        headers={**(headers or {}), "X-Request-ID": request_id},
    )


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        return response(422, "validation_error", "Check the submitted fields.")

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        codes = {
            400: "bad_request",
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            405: "method_not_allowed",
            409: "conflict",
            429: "rate_limited",
            503: "unavailable",
        }
        return response(
            exc.status_code,
            codes.get(exc.status_code, "http_error"),
            str(exc.detail),
            exc.headers,
        )

    @app.exception_handler(500)
    async def unexpected_error(request: Request, exc: Exception):
        return response(500, "internal_error", "An unexpected error occurred.")
