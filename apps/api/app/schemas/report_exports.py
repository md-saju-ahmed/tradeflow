from datetime import date
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

ReportKind = Literal["sales", "purchases", "inventory-valuation", "low-stock"]
FilterText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]


class ExportInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: ReportKind
    start: date | None = None
    end: date | None = None
    warehouse: FilterText = ""
    product: FilterText = ""
    category: FilterText = ""
    configured: bool = False

    @model_validator(mode="after")
    def validate_filters(self) -> Self:
        if self.start and self.end and (self.start > self.end):
            raise ValueError("The start date must be on or before the end date.")
        if (
            self.kind not in ("sales", "purchases")
            and (self.start or self.end)
            or (self.kind in ("sales", "purchases") and self.warehouse)
            or (self.kind != "inventory-valuation" and self.category)
            or (self.kind != "low-stock" and (self.product or self.configured))
        ):
            raise ValueError("The filters must match the report.")
        return self


class ExportTooLarge(Exception):
    pass
