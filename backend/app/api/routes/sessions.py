from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.database import get_db
from app.core.security import verify_api_key
from app.models.session import SessionCreate, SessionResponse
from app.services import sessions_service
from fastapi import Security

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.get("", response_model=list[SessionResponse], summary="Danh sách sessions của kit")
def get_sessions(
    kit_id: str,
    db: Any = Depends(get_db),
) -> list[SessionResponse]:
    return sessions_service.list_sessions(db, kit_id)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=SessionResponse,
    summary="Bắt đầu session mới",
)
def start_session(
    payload: SessionCreate,
    _: str = Security(verify_api_key),
    db: Any = Depends(get_db),
) -> SessionResponse:
    return sessions_service.create_session(db, payload)


@router.post(
    "/{session_id}/stop",
    response_model=SessionResponse,
    summary="Kết thúc session",
)
def stop_session(
    session_id: str,
    _: str = Security(verify_api_key),
    db: Any = Depends(get_db),
) -> SessionResponse:
    result = sessions_service.stop_session(db, session_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Session '{session_id}' not found.",
        )
    return result
