from datetime import date
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints


class InvoiceInput(BaseModel):
    sales_order_id: UUID


class PaymentInput(BaseModel):
    amount: Annotated[Decimal, Field(gt=0, max_digits=34, decimal_places=8)]
    payment_date: date
    method: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
    ]
    reference: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
    ]
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = (
        ""
    )
