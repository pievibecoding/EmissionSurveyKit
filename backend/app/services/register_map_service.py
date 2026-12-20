"""
register_map_service.py

Loads the register map from DB and applies scaling to raw register dicts.
Fuel flow is a computed field: int_part + dec_part/10 (register pair 30617+30618).
Temperature unit conversion (°F→°C) uses the temp_unit_flag (register 11004, FC02).
"""
import json
import logging
from datetime import timezone
from typing import Any

from app.models.register_map import RegisterMapEntry, RegisterMapUpdate

log = logging.getLogger(__name__)

# Fuel flow register addresses (special computed field)
_FF_INT_ADDR  = 30617
_FF_DEC_ADDR  = 30618
_TEMP_FLAG_ADDR = 11004   # FC02: 0=°C, 1=°F
_EGA_ONLINE_ADDR = 11809  # FC02


def _signed16(v: int) -> int:
    return v if v < 0x8000 else v - 0x10000


def get_all(db: Any) -> list[RegisterMapEntry]:
    rows = db.execute(
        "SELECT manual_addr, field_name, label, fc, scale, signed, unit, is_active, updated_at "
        "FROM register_map ORDER BY manual_addr"
    ).fetchall()
    return [RegisterMapEntry(
        manual_addr=r[0], field_name=r[1], label=r[2], fc=r[3],
        scale=r[4], signed=bool(r[5]), unit=r[6],
        is_active=bool(r[7]), updated_at=r[8],
    ) for r in rows]


def get_one(db: Any, manual_addr: int) -> RegisterMapEntry | None:
    row = db.execute(
        "SELECT manual_addr, field_name, label, fc, scale, signed, unit, is_active, updated_at "
        "FROM register_map WHERE manual_addr = ?", (manual_addr,)
    ).fetchone()
    if not row:
        return None
    return RegisterMapEntry(
        manual_addr=row[0], field_name=row[1], label=row[2], fc=row[3],
        scale=row[4], signed=bool(row[5]), unit=row[6],
        is_active=bool(row[7]), updated_at=row[8],
    )


def update_entry(db: Any, manual_addr: int, patch: RegisterMapUpdate) -> RegisterMapEntry | None:
    existing = get_one(db, manual_addr)
    if not existing:
        return None

    updates = {}
    if patch.field_name is not None:  updates["field_name"] = patch.field_name
    if patch.label      is not None:  updates["label"]      = patch.label
    if patch.scale      is not None:  updates["scale"]      = patch.scale
    if patch.signed     is not None:  updates["signed"]     = int(patch.signed)
    if patch.unit       is not None:  updates["unit"]       = patch.unit
    if patch.is_active  is not None:  updates["is_active"]  = int(patch.is_active)

    if not updates:
        return existing

    from datetime import datetime
    updates["updated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

    set_clause = ", ".join(f"{k} = ?" for k in updates)
    db.execute(
        f"UPDATE register_map SET {set_clause} WHERE manual_addr = ?",
        list(updates.values()) + [manual_addr],
    )
    db.commit()
    return get_one(db, manual_addr)


def scale_registers(raw: dict[str, int], db: Any) -> dict[str, Any]:
    """
    Convert raw register dict {"30602": 456, ...} to scaled engineering values.
    Returns dict with field_name keys + special computed fuel_flow.
    """
    reg_map = {str(e.manual_addr): e for e in get_all(db) if e.is_active}

    result: dict[str, Any] = {}

    # Temperature unit flag (FC02 discrete, stored in raw registers)
    temp_flag = raw.get(str(_TEMP_FLAG_ADDR), 0)

    # EGA online flag
    ega_online = raw.get(str(_EGA_ONLINE_ADDR), 1)
    result["ega_online"] = int(ega_online)

    # If EGA offline → all analogue values are null
    if not ega_online:
        for entry in reg_map.values():
            if entry.field_name not in ("ega_online", "temp_unit_flag"):
                result[entry.field_name] = None
        result["fuel_flow"] = None
        return result

    # Scale each active register
    for addr_str, entry in reg_map.items():
        if addr_str not in raw:
            result[entry.field_name] = None
            continue

        raw_val = raw[addr_str]
        v = _signed16(raw_val) if entry.signed else raw_val
        scaled = round(v * entry.scale,
                       max(0, len(str(entry.scale).rstrip("0").split(".")[-1])))

        # °F → °C conversion for temperature fields
        if entry.unit == "°C" and temp_flag == 1:
            scaled = round((scaled - 32) * 5 / 9, 2)

        result[entry.field_name] = scaled

    # Fuel flow: computed from register pair 30617 (int) + 30618 (dec×10)
    ff_int = raw.get(str(_FF_INT_ADDR))
    ff_dec = raw.get(str(_FF_DEC_ADDR))
    if ff_int is not None and ff_dec is not None:
        result["fuel_flow"] = round(ff_int + ff_dec / 10.0, 1)
    else:
        result["fuel_flow"] = None

    return result
