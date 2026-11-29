from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class AcceptedLine(BaseModel):
    line_id: UUID
    accepted_quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]

    @field_validator("accepted_quantity")
    @classmethod
    def canonical_quantity(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class ReceiptInput(BaseModel):
    lines: Annotated[list[AcceptedLine], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_lines(self) -> Self:
        self.lines.sort(key=lambda line: line.line_id)
        if len({line.line_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each order line can appear only once per receipt.")
        return self
