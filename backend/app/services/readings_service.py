import json
from datetime import timezone
from typing import Any

from app.models.reading import ReadingCreate, ReadingRawResponse, ReadingResponse
from app.services.register_map_service import scale_registers


def _to_utc_str(dt: object) -> str:
    if hasattr(dt, "astimezone"):
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
    return str(dt)


def _row_to_response(r: Any) -> ReadingResponse:
    # r: id, kit_id, recorded_at, received_at,
    #    o2_pct, co_ppm, co2_pct, nox_ppm, flue_temp_c, fuel_flow, fuel_unit,
    #    no_ppm, efficiency_ega, ambient_temp_c, ega_error, ega_online
    return ReadingResponse(
        id=r[0], kit_id=r[1], ts=r[2], received_at=r[3],
        o2=r[4], co=r[5], co2=r[6], nox=r[7],
        flue_temp=r[8], fuel_flow=r[9], fuel_unit=r[10],
        no=r[11], efficiency_ega=r[12],
        ambient_temp=r[13], ega_error=r[14], ega_online=r[15],
    )


def _row_to_raw_response(r: Any) -> ReadingRawResponse:
    raw_registers = None
    if r[16]:
        try:
            raw_registers = json.loads(r[16])
        except (json.JSONDecodeError, TypeError):
            pass
    return ReadingRawResponse(
        id=r[0], kit_id=r[1], ts=r[2], received_at=r[3],
        o2=r[4], co=r[5], co2=r[6], nox=r[7],
        flue_temp=r[8], fuel_flow=r[9], fuel_unit=r[10],
        no=r[11], efficiency_ega=r[12],
        ambient_temp=r[13], ega_error=r[14], ega_online=r[15],
        raw_registers=raw_registers,
    )


def insert(db: Any, payload: ReadingCreate) -> dict:
    recorded_at_str = _to_utc_str(payload.recorded_at)

    # Scale raw registers using DB register map
    scaled = scale_registers(payload.registers, db)

    cursor = db.execute(
        """
        INSERT INTO readings (
            kit_id, recorded_at,
            o2_pct, co_ppm, co2_pct, nox_ppm, flue_temp_c,
            fuel_flow, fuel_unit,
            raw_json, raw_registers
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            payload.kit_id,
            recorded_at_str,
            scaled.get("o2_pct"),
            scaled.get("co_ppm"),
            scaled.get("co2_pct"),
            scaled.get("nox_ppm"),
            scaled.get("flue_temp_c"),
            scaled.get("fuel_flow"),
            None,
            json.dumps({                        # raw_json: extras for reference
                "no_ppm":        scaled.get("no_ppm"),
                "efficiency_ega": scaled.get("efficiency_ega"),
                "ambient_temp_c": scaled.get("ambient_temp_c"),
                "ega_error":     scaled.get("ega_error"),
                "ega_online":    scaled.get("ega_online"),
            }),
            json.dumps(payload.registers),      # raw_registers: raw ints
        ),
    )
    db.commit()
    return {"status": "ok", "id": cursor.lastrowid}


# Extras come from raw_json (stored as JSON) since the readings table
# doesn't have dedicated columns for them yet.
_SELECT = """
    SELECT
        r.id, r.kit_id, r.recorded_at, r.received_at,
        r.o2_pct, r.co_ppm, r.co2_pct, r.nox_ppm, r.flue_temp_c,
        r.fuel_flow, r.fuel_unit,
        json_extract(r.raw_json, '$.no_ppm'),
        json_extract(r.raw_json, '$.efficiency_ega'),
        json_extract(r.raw_json, '$.ambient_temp_c'),
        json_extract(r.raw_json, '$.ega_error'),
        json_extract(r.raw_json, '$.ega_online'),
        r.raw_registers
    FROM readings r
"""


def query(db: Any, kit_id: str, from_ts: str | None = None,
          to_ts: str | None = None, limit: int = 500,
          step: int = 1) -> list[ReadingResponse]:
    sql = _SELECT + " WHERE r.kit_id = ?"
    params: list = [kit_id]
    if from_ts:
        sql += " AND r.recorded_at >= ?"; params.append(from_ts)
    if to_ts:
        sql += " AND r.recorded_at <= ?"; params.append(to_ts)
    sql += " ORDER BY r.recorded_at ASC LIMIT ?"
    params.append(limit)
    rows = db.execute(sql, params).fetchall()
    if step > 1:
        rows = rows[::step]
    return [_row_to_response(r) for r in rows]


def get_latest(db: Any, kit_id: str) -> ReadingResponse | None:
    row = db.execute(
        _SELECT + " WHERE r.kit_id = ? ORDER BY r.recorded_at DESC LIMIT 1",
        (kit_id,),
    ).fetchone()
    return _row_to_response(row) if row else None


def get_latest_raw(db: Any, kit_id: str) -> ReadingRawResponse | None:
    row = db.execute(
        _SELECT + " WHERE r.kit_id = ? ORDER BY r.recorded_at DESC LIMIT 1",
        (kit_id,),
    ).fetchone()
    return _row_to_raw_response(row) if row else None
