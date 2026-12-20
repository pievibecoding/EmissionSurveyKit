from pydantic import BaseModel


class RegisterMapEntry(BaseModel):
    manual_addr: int
    field_name:  str
    label:       str
    fc:          int          # 2 or 4
    scale:       float
    signed:      bool
    unit:        str | None
    is_active:   bool
    updated_at:  str


class RegisterMapUpdate(BaseModel):
    """Fields the user can change via PUT."""
    field_name:  str | None = None
    label:       str | None = None
    scale:       float | None = None
    signed:      bool | None = None
    unit:        str | None = None
    is_active:   bool | None = None
