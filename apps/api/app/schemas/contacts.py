from typing import Annotated

from pydantic import BaseModel, EmailStr, StringConstraints

from app.schemas.identity import Name

ContactText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class ContactInput(BaseModel):
    name: Name
    contact_person: ContactText = ""
    email: EmailStr | None = None
    phone: ContactText = ""
    address: LongText = ""
    notes: LongText = ""
