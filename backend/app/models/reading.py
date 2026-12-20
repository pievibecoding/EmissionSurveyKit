from datetime import datetime
from pydantic import BaseModel, field_validator


class ReadingCreate(BaseModel):
    """
    Payload sent by router script → POST /api/readings.
    Router sends raw register values; backend scales them.
    """
    kit_id:      str
    recorded_at: datetime                       # ISO 8601 UTC

    # Raw register dict: {"30602": 456, "30604": 80, ...}
    # Keys are manual address strings (as printed in DTI manual)
    registers:   dict[str, int]

    @field_validator("recorded_at", mode="before")
    @classmethod
    def ensure_utc_string(cls, v: object) -> object:
        return v


class ReadingResponse(BaseModel):
    """
    Response shape consumed by the frontend.
    Uses short field names matching frontend types/telemetry.ts.
    """
    id:           int
    kit_id:       str
    ts:           str           # = recorded_at, renamed for frontend
    received_at:  str

    # Scaled values
    o2:           float | None
    co:           float | None
    co2:          float | None
    nox:          float | None
    flue_temp:    float | None
    fuel_flow:    float | None
    fuel_unit:    str | None

    # Optional extras
    no:           float | None = None
    efficiency_ega: float | None = None
    ambient_temp: float | None = None
    ega_error:    int | None = None
    ega_online:   int | None = None


class ReadingCreatedResponse(BaseModel):
    status: str = "ok"
    id:     int


class ReadingRawResponse(BaseModel):
    """Full response including raw registers – for debug/commissioning tab."""
    id:            int
    kit_id:        str
    ts:            str
    received_at:   str
    raw_registers: dict[str, int] | None   # {manual_addr_str: raw_value}

    # Scaled values (same as ReadingResponse)
    o2:            float | None
    co:            float | None
    co2:           float | None
    nox:           float | None
    flue_temp:     float | None
    fuel_flow:     float | None
    fuel_unit:     str | None
    no:            float | None = None
    efficiency_ega: float | None = None
    ambient_temp:  float | None = None
    ega_error:     int | None = None
    ega_online:    int | None = None
