from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.identity import Name

Price = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]


class ProductInput(BaseModel):
    name: Name
    sku: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)
    ]
    category_id: UUID | None = None
    unit_id: UUID
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=2000)
    ] = ""
    cost_price: Price
    selling_price: Price


class DefinitionInput(BaseModel):
    name: Name
