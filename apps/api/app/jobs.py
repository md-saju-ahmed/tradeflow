"""Signed QStash callback routes; no browser-session or origin bypass."""

import os
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response
from qstash import Receiver

from app.services import jobs as service

router = APIRouter(prefix="/api/v1/jobs", include_in_schema=False)


def dispatch_after_response(request: Request, background: BackgroundTasks) -> None:
    if request.method in (
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
    ) and not request.url.path.startswith("/api/v1/jobs/"):
        background.add_task(service.dispatch_due)


async def verify(request: Request) -> None:
    if os.getenv("JOB_TRANSPORT", "local") != "qstash":
        raise HTTPException(404, "Not found.")
    try:
        receiver = Receiver(
            current_signing_key=os.environ["QSTASH_CURRENT_SIGNING_KEY"],
            next_signing_key=os.environ["QSTASH_NEXT_SIGNING_KEY"],
        )
        destination = os.environ["JOB_CALLBACK_ORIGIN"].rstrip("/") + request.url.path
        valid = receiver.verify(
            signature=request.headers.get("Upstash-Signature", ""),
            body=(await request.body()).decode(),
            url=destination,
        )
        if valid is False:
            raise ValueError("Invalid signature")
    except Exception:
        raise HTTPException(401, "Invalid job signature.") from None


@router.post("/maintenance", status_code=204)
async def reconcile(request: Request) -> Response:
    await verify(request)
    from starlette.concurrency import run_in_threadpool

    await run_in_threadpool(service.maintenance)
    return Response(status_code=204)


@router.post("/{identifier}", status_code=204)
async def receive(identifier: UUID, request: Request) -> Response:
    await verify(request)
    from starlette.concurrency import run_in_threadpool

    if not await run_in_threadpool(service.execute, identifier):
        raise HTTPException(503, "Job is busy or not due.")
    return Response(status_code=204)
