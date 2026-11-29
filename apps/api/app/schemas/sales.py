from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class SalesLine(BaseModel):
    product_id: UUID
    quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]
    unit_price: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]

    @field_validator("quantity", "unit_price")
    @classmethod
    def canonical_decimal(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class SalesDraft(BaseModel):
    customer_id: UUID
    warehouse_id: UUID
    lines: Annotated[list[SalesLine], Field(min_length=1, max_length=100)]
    confirm_now: bool = False

    @model_validator(mode="after")
    def unique_products(self) -> Self:
        if len({line.product_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each product can appear on only one line.")
        return self
