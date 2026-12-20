from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Security, status

from app.core.database import get_db
from app.core.security import verify_api_key
from app.models.register_map import RegisterMapEntry, RegisterMapUpdate
from app.services import register_map_service

router = APIRouter(prefix="/api/register-map", tags=["register-map"])


@router.get("", response_model=list[RegisterMapEntry],
            summary="Danh sách register map")
def get_register_map(db: Any = Depends(get_db)) -> list[RegisterMapEntry]:
    return register_map_service.get_all(db)


@router.put("/{manual_addr}", response_model=RegisterMapEntry,
            summary="Cập nhật register (scale, label, field_name)")
def update_register(
    manual_addr: int,
    patch: RegisterMapUpdate,
    _: str = Security(verify_api_key),
    db: Any = Depends(get_db),
) -> RegisterMapEntry:
    result = register_map_service.update_entry(db, manual_addr, patch)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Register {manual_addr} not found",
        )
    return result
