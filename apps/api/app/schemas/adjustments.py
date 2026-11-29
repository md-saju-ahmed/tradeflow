from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator


class AdjustmentInput(BaseModel):
    warehouse_id: UUID
    product_id: UUID
    quantity_delta: Annotated[Decimal, Field(max_digits=18, decimal_places=4)]
    reason: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
    ]

    @field_validator("quantity_delta")
    @classmethod
    def nonzero_delta(cls, value: Decimal) -> Decimal:
        if not value:
            raise ValueError("Quantity delta must be nonzero.")
        return value.quantize(Decimal("0.0001"))
