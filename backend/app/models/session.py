from pydantic import BaseModel


class SessionCreate(BaseModel):
    """Matches frontend CreateSessionPayload."""
    kit_id: str
    name: str
    site: str
    boiler: str
    notes: str = ""


class SessionResponse(BaseModel):
    """Matches frontend SurveySession interface."""
    id: str
    kit_id: str
    name: str
    site: str
    boiler: str
    notes: str
    start_ts: str
    end_ts: str | None
