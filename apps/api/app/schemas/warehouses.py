from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.schemas.identity import Name


class WarehouseInput(BaseModel):
    name: Name
    code: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)
    ]
    address: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=2000)
    ] = ""
