from datetime import datetime
from pydantic import BaseModel, field_validator


class ReadingCreate(BaseModel):
    """Payload sent by router script → POST /api/readings."""
    kit_id: str
    recorded_at: datetime           # ISO 8601 UTC

    # Raw field names from router (snake_case with units)
    o2_pct: float | None = None
    co_ppm: float | None = None
    co2_pct: float | None = None
    nox_ppm: float | None = None
    flue_temp_c: float | None = None
    fuel_flow: float | None = None
    fuel_unit: str | None = None

    @field_validator("recorded_at", mode="before")
    @classmethod
    def ensure_utc_string(cls, v: object) -> object:
        return v


class ReadingResponse(BaseModel):
    """
    Response shape consumed by the frontend.
    Uses short field names matching frontend types/telemetry.ts:
      ts, o2, co, co2, nox, flue_temp, fuel_flow
    """
    id: int
    kit_id: str
    ts: str                          # = recorded_at, renamed for frontend
    received_at: str
    o2: float | None
    co: float | None
    co2: float | None
    nox: float | None
    flue_temp: float | None
    fuel_flow: float | None
    fuel_unit: str | None


class ReadingCreatedResponse(BaseModel):
    status: str = "ok"
    id: int
