from pydantic import BaseModel, field_validator


class ReportQuery(BaseModel):
    """Query parameters for report export endpoints."""
    kit_id: str
    from_ts: str | None = None   # ISO 8601 UTC, e.g. "2024-01-15T00:00:00Z"
    to_ts: str | None = None
    limit: int = 5000

    @field_validator("limit")
    @classmethod
    def cap_limit(cls, v: int) -> int:
        if v > 10000:
            raise ValueError("limit cannot exceed 10000")
        return v
