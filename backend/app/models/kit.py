from pydantic import BaseModel


class KitResponse(BaseModel):
    """Matches frontend Kit interface: { kit_id, name, last_seen }"""
    kit_id: str
    name: str
    last_seen: str | None
