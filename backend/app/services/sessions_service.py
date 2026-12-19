import uuid
from datetime import timezone, datetime
from typing import Any

from app.models.session import SessionCreate, SessionResponse


def _now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def _row_to_response(r: Any) -> SessionResponse:
    return SessionResponse(
        id=r[0],
        kit_id=r[1],
        name=r[2],
        site=r[3],
        boiler=r[4],
        notes=r[5],
        start_ts=r[6],
        end_ts=r[7],
    )


def list_sessions(db: Any, kit_id: str) -> list[SessionResponse]:
    rows = db.execute(
        """
        SELECT id, kit_id, name, site, boiler, notes, start_ts, end_ts
        FROM sessions
        WHERE kit_id = ?
        ORDER BY start_ts DESC
        """,
        (kit_id,),
    ).fetchall()
    return [_row_to_response(r) for r in rows]


def create_session(db: Any, payload: SessionCreate) -> SessionResponse:
    session_id = f"sess-{uuid.uuid4().hex[:8]}"
    start_ts = _now_utc()

    db.execute(
        """
        INSERT INTO sessions (id, kit_id, name, site, boiler, notes, start_ts)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            session_id,
            payload.kit_id,
            payload.name.strip(),
            payload.site.strip(),
            payload.boiler.strip(),
            payload.notes.strip(),
            start_ts,
        ),
    )
    db.commit()

    return SessionResponse(
        id=session_id,
        kit_id=payload.kit_id,
        name=payload.name.strip(),
        site=payload.site.strip(),
        boiler=payload.boiler.strip(),
        notes=payload.notes.strip(),
        start_ts=start_ts,
        end_ts=None,
    )


def stop_session(db: Any, session_id: str) -> SessionResponse | None:
    end_ts = _now_utc()

    db.execute(
        "UPDATE sessions SET end_ts = ? WHERE id = ? AND end_ts IS NULL",
        (end_ts, session_id),
    )
    db.commit()

    row = db.execute(
        """
        SELECT id, kit_id, name, site, boiler, notes, start_ts, end_ts
        FROM sessions WHERE id = ?
        """,
        (session_id,),
    ).fetchone()

    return _row_to_response(row) if row else None
