from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class PurchaseLine(BaseModel):
    product_id: UUID
    quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]
    unit_cost: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]

    @field_validator("quantity", "unit_cost")
    @classmethod
    def canonical_decimal(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class PurchaseDraft(BaseModel):
    supplier_id: UUID
    warehouse_id: UUID
    lines: Annotated[list[PurchaseLine], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_products(self) -> Self:
        if len({line.product_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each product can appear on only one line.")
        return self
