from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, Field


class ThresholdInput(BaseModel):
    threshold: Annotated[Decimal, Field(ge=0, max_digits=18, decimal_places=4)]
