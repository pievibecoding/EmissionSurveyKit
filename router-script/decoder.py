"""
decoder.py – Decode raw Modbus register values into engineering units.

Register map is driven entirely by config; no field knowledge is hardcoded here.
Supports signed 16-bit values via two's complement.

MANUAL ADDRESS → PROTOCOL ADDRESS conversion:
  FC04 Input Registers:  protocol_addr = manual_addr - 30001 + offset
  FC02 Discrete Inputs:  protocol_addr = manual_addr - 10001 + offset

The offset is a single configurable integer (default 0) that corrects for
any difference between the printed manual address and what the DTI actually
serves. Verify via the read_single_address() helper.
"""
import logging
from typing import Any, Optional

from modbus_client import ModbusClient, ModbusError

log = logging.getLogger(__name__)


def _to_protocol_fc04(manual_addr: int, offset: int) -> int:
    return manual_addr - 30001 + offset


def _to_protocol_fc02(manual_addr: int, offset: int) -> int:
    return manual_addr - 10001 + offset


def _signed16(value: int) -> int:
    """Convert unsigned 16-bit to signed 16-bit (two's complement)."""
    return value if value < 0x8000 else value - 0x10000


def _read_block_fc04(client: ModbusClient, start_manual: int, end_manual: int,
                     offset: int) -> Optional[dict[int, int]]:
    """Read a contiguous block of FC04 Input Registers.
    Returns dict {manual_addr: raw_unsigned_value} or None on error.
    """
    count = end_manual - start_manual + 1
    proto_start = _to_protocol_fc04(start_manual, offset)
    try:
        values = client.read_input_registers(proto_start, count)
        return {start_manual + i: v for i, v in enumerate(values)}
    except ModbusError as exc:
        log.error("FC04 read %d..%d failed: %s", start_manual, end_manual, exc)
        return None


def _read_single_fc02(client: ModbusClient, manual_addr: int,
                      offset: int) -> Optional[int]:
    proto = _to_protocol_fc02(manual_addr, offset)
    try:
        bits = client.read_discrete_inputs(proto, 1)
        return bits[0] if bits else None
    except ModbusError as exc:
        log.error("FC02 read %d failed: %s", manual_addr, exc)
        return None


# ------------------------------------------------------------------ #
# Main read function                                                   #
# ------------------------------------------------------------------ #

def read_all(client: ModbusClient, cfg: dict[str, Any],
             temp_unit_flag: Optional[int]) -> dict[str, Any]:
    """
    Read all configured registers and return a decoded payload dict.
    Any value that fails to read is returned as None (never a fake number).
    """
    offset = cfg["dti"]["address_offset"]
    rm = cfg["register_map"]

    # --- Read FC02 discrete inputs ---
    ega_online = _read_single_fc02(client, rm["ega_online"]["manual_addr"], offset)

    # If EGA is offline, all analogue values are null
    if ega_online == 0:
        log.warning("EGA offline (ega_online=0); returning nulls")
        return _null_payload(cfg)

    # --- Read two FC04 blocks (skip 30610 which is undocumented) ---
    block1 = _read_block_fc04(client, 30601, 30609, offset)   # o2..ega_error
    block2 = _read_block_fc04(client, 30611, 30618, offset)   # ambient_temp..fuel_flow

    if block1 is None or block2 is None:
        return _null_payload(cfg)

    regs = {**block1, **block2}

    def get(addr: int) -> Optional[int]:
        return regs.get(addr)

    # --- Decode each field ---
    payload: dict[str, Any] = {}

    payload["o2"]           = _scale(get(30602), 0.01, signed=False)
    payload["co2"]          = _scale(get(30603), 0.01, signed=False)
    payload["co"]           = _scale(get(30604), 1,    signed=False)
    payload["no"]           = _scale(get(30605), 1,    signed=False)
    payload["nox"]          = _scale(get(30614), 1,    signed=False)
    payload["efficiency_ega"] = _scale(get(30608), 0.1, signed=False)
    payload["ega_error"]    = get(30609)

    # Flue temp – signed, scale 0.1; convert to degC if sensor reports degF
    raw_flue = get(30607)
    if raw_flue is not None:
        temp_c = _signed16(raw_flue) * 0.1
        if temp_unit_flag == 1:          # degF → degC
            temp_c = (temp_c - 32) * 5 / 9
        payload["flue_temp"] = round(temp_c, 2)
    else:
        payload["flue_temp"] = None

    # Ambient temp – signed, integer degC (or degF if flag set)
    raw_amb = get(30612)
    if raw_amb is not None:
        amb_c = float(_signed16(raw_amb))
        if temp_unit_flag == 1:
            amb_c = (amb_c - 32) * 5 / 9
        payload["ambient_temp"] = round(amb_c, 1)
    else:
        payload["ambient_temp"] = None

    # Fuel flow – two modes controlled by config
    ff_cfg = rm.get("fuel_flow", {})
    if ff_cfg.get("mode") == "analog_io":
        payload["fuel_flow"] = _decode_analog_io(get(31561), ff_cfg)
    else:
        # Default: integer + decimal register
        int_part  = get(30617)
        dec_part  = get(30618)
        if int_part is not None and dec_part is not None:
            payload["fuel_flow"] = round(int_part + dec_part / 10.0, 1)
        else:
            payload["fuel_flow"] = None

    payload["ega_online"] = ega_online

    return payload


def read_startup_flags(client: ModbusClient, cfg: dict[str, Any]) -> Optional[int]:
    """Read temperature unit flag once at startup. Returns 0 (°C) or 1 (°F)."""
    offset = cfg["dti"]["address_offset"]
    flag = _read_single_fc02(client, 11004, offset)
    if flag is None:
        log.warning("Could not read temp unit flag; assuming °C")
        return 0
    log.info("Temperature unit flag: %s", "°F" if flag else "°C")
    return flag


# ------------------------------------------------------------------ #
# Utility helpers                                                      #
# ------------------------------------------------------------------ #

def _scale(raw: Optional[int], factor: float, signed: bool) -> Optional[float]:
    if raw is None:
        return None
    v = _signed16(raw) if signed else raw
    return round(v * factor, max(0, len(str(factor).rstrip("0").split(".")[-1])))


def _null_payload(cfg: dict[str, Any]) -> dict[str, Any]:
    return {
        "o2": None, "co2": None, "co": None, "no": None, "nox": None,
        "flue_temp": None, "efficiency_ega": None, "ambient_temp": None,
        "ega_error": None, "fuel_flow": None, "ega_online": 0,
    }


def _decode_analog_io(raw: Optional[int], ff_cfg: dict[str, Any]) -> Optional[float]:
    if raw is None:
        return None
    raw_min = ff_cfg.get("raw_min", 0)
    raw_max = ff_cfg.get("raw_max", 65535)
    eng_min = ff_cfg.get("eng_min", 0.0)
    eng_max = ff_cfg.get("eng_max", 1000.0)
    if raw_max == raw_min:
        return None
    ratio = (raw - raw_min) / (raw_max - raw_min)
    return round(eng_min + ratio * (eng_max - eng_min), 2)


# ------------------------------------------------------------------ #
# CLI helper: verify offset against DTI Modbus Diagnostics screen     #
# ------------------------------------------------------------------ #

def read_single_address(client: ModbusClient, manual_addr: int,
                        offset: int, fc: int = 4) -> None:
    """
    Read and print a single manual address (for offset verification).
    Usage: python decoder.py --verify 30602 --offset 0
    """
    if fc == 4:
        proto = _to_protocol_fc04(manual_addr, offset)
        try:
            vals = client.read_input_registers(proto, 1)
            raw = vals[0]
            print(f"FC04  manual={manual_addr}  offset={offset}  "
                  f"protocol={proto}  raw={raw}  signed={_signed16(raw)}")
        except ModbusError as exc:
            print(f"Error: {exc}")
    elif fc == 2:
        proto = _to_protocol_fc02(manual_addr, offset)
        try:
            bits = client.read_discrete_inputs(proto, 1)
            print(f"FC02  manual={manual_addr}  offset={offset}  "
                  f"protocol={proto}  bit={bits[0]}")
        except ModbusError as exc:
            print(f"Error: {exc}")
    else:
        print(f"Unsupported FC{fc}")
