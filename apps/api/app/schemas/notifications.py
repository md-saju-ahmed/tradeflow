from pydantic import BaseModel, StrictBool


class NotificationPreferences(BaseModel):
    low_stock_email: StrictBool
    order_email: StrictBool
