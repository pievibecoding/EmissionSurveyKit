from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Security, status

from app.core.database import get_db
from app.core.security import verify_api_key
from app.models.reading import (ReadingCreate, ReadingCreatedResponse,
                                 ReadingRawResponse, ReadingResponse)
from app.services import readings_service

router = APIRouter(prefix="/api/readings", tags=["readings"])


@router.post("", status_code=status.HTTP_201_CREATED,
             response_model=ReadingCreatedResponse,
             summary="Nhận raw registers từ router script")
async def create_reading(
    payload: ReadingCreate,
    _: str = Security(verify_api_key),
    db: Any = Depends(get_db),
) -> ReadingCreatedResponse:
    try:
        result = readings_service.insert(db, payload)
        return ReadingCreatedResponse(**result)
    except Exception as exc:
        if "UNIQUE constraint failed" in str(exc):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"duplicate reading for {payload.kit_id} at {payload.recorded_at}",
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to store reading",
        ) from exc


@router.get("/latest", response_model=ReadingResponse,
            summary="Reading mới nhất (scaled)")
async def get_latest_reading(
    kit_id: str = Query(...),
    db: Any = Depends(get_db),
) -> ReadingResponse:
    result = readings_service.get_latest(db, kit_id)
    if result is None:
        raise HTTPException(status_code=404,
                            detail=f"No readings found for kit_id='{kit_id}'")
    return result


@router.get("/latest-raw", response_model=ReadingRawResponse,
            summary="Reading mới nhất với raw registers (debug/commissioning)")
async def get_latest_raw(
    kit_id: str = Query(...),
    db: Any = Depends(get_db),
) -> ReadingRawResponse:
    result = readings_service.get_latest_raw(db, kit_id)
    if result is None:
        raise HTTPException(status_code=404,
                            detail=f"No readings found for kit_id='{kit_id}'")
    return result


@router.get("", response_model=list[ReadingResponse],
            summary="Danh sách readings theo kit và thời gian")
async def get_readings(
    kit_id: str,
    from_ts: str | None = None,
    to_ts:   str | None = None,
    limit:   int = Query(default=500, le=5000),
    step:    int = Query(default=1, ge=1, le=600),
    db: Any = Depends(get_db),
) -> list[ReadingResponse]:
    return readings_service.query(db, kit_id, from_ts, to_ts, limit, step)
