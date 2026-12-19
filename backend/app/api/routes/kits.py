from typing import Any

from fastapi import APIRouter, Depends

from app.core.database import get_db
from app.models.kit import KitResponse
from app.services import kits_service

router = APIRouter(prefix="/api/kits", tags=["kits"])


@router.get("", response_model=list[KitResponse], summary="Danh sách kits")
def get_kits(db: Any = Depends(get_db)) -> list[KitResponse]:
    return kits_service.list_kits(db)
