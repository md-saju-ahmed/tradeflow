from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class TransferInput(BaseModel):
    source_warehouse_id: UUID
    destination_warehouse_id: UUID
    product_id: UUID
    quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]

    @field_validator("quantity")
    @classmethod
    def canonical_quantity(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))

    @model_validator(mode="after")
    def distinct_warehouses(self) -> Self:
        if self.source_warehouse_id == self.destination_warehouse_id:
            raise ValueError("Choose two different warehouses.")
        return self
