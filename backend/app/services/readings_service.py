import json
import sqlite3
from datetime import timezone
from typing import Any

from app.models.reading import ReadingCreate, ReadingResponse


def _to_utc_str(dt: object) -> str:
    if hasattr(dt, "astimezone"):
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    return str(dt)


def _row_to_response(r: Any) -> ReadingResponse:
    """Map a DB row to ReadingResponse (frontend field names)."""
    return ReadingResponse(
        id=r[0],
        kit_id=r[1],
        ts=r[2],           # recorded_at → ts
        received_at=r[3],
        o2=r[4],           # o2_pct → o2
        co=r[5],           # co_ppm → co
        co2=r[6],          # co2_pct → co2
        nox=r[7],          # nox_ppm → nox
        flue_temp=r[8],    # flue_temp_c → flue_temp
        fuel_flow=r[9],
        fuel_unit=r[10],
    )


def insert(db: Any, payload: ReadingCreate) -> dict:
    """Insert one reading. Raises on UNIQUE constraint."""
    recorded_at_str = _to_utc_str(payload.recorded_at)
    raw = json.dumps(payload.model_dump(mode="json"), default=str)

    cursor = db.execute(
        """
        INSERT INTO readings
            (kit_id, recorded_at, o2_pct, co_ppm, co2_pct,
             nox_ppm, flue_temp_c, fuel_flow, fuel_unit, raw_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            payload.kit_id,
            recorded_at_str,
            payload.o2_pct,
            payload.co_ppm,
            payload.co2_pct,
            payload.nox_ppm,
            payload.flue_temp_c,
            payload.fuel_flow,
            payload.fuel_unit,
            raw,
        ),
    )
    db.commit()
    return {"status": "ok", "id": cursor.lastrowid}


def query(
    db: Any,
    kit_id: str,
    from_ts: str | None = None,
    to_ts: str | None = None,
    limit: int = 500,
    step: int = 1,
) -> list[ReadingResponse]:
    """
    Query readings with optional time range and step downsampling.
    step=N means return every N-th row (server-side thinning).
    """
    sql = """
        SELECT id, kit_id, recorded_at, received_at,
               o2_pct, co_ppm, co2_pct, nox_ppm, flue_temp_c,
               fuel_flow, fuel_unit
        FROM readings
        WHERE kit_id = ?
    """
    params: list = [kit_id]

    if from_ts:
        sql += " AND recorded_at >= ?"
        params.append(from_ts)
    if to_ts:
        sql += " AND recorded_at <= ?"
        params.append(to_ts)

    sql += " ORDER BY recorded_at ASC LIMIT ?"
    params.append(limit)

    rows = db.execute(sql, params).fetchall()

    # Apply step downsampling
    if step > 1:
        rows = rows[::step]

    return [_row_to_response(r) for r in rows]


def get_latest(db: Any, kit_id: str) -> ReadingResponse | None:
    """Return the most recent reading for a kit."""
    row = db.execute(
        """
        SELECT id, kit_id, recorded_at, received_at,
               o2_pct, co_ppm, co2_pct, nox_ppm, flue_temp_c,
               fuel_flow, fuel_unit
        FROM readings
        WHERE kit_id = ?
        ORDER BY recorded_at DESC
        LIMIT 1
        """,
        (kit_id,),
    ).fetchone()
    return _row_to_response(row) if row else None
