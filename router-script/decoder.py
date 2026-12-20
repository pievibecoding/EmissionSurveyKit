"""
decoder.py – Read raw Modbus registers and return them as a flat dict.

Scale/decode logic has moved to the backend (readings_service + register_map_service).
Router only reads raw 16-bit integers and sends them verbatim.

Address conversion (manual → protocol):
  FC04 Input Registers:  protocol = manual_addr - 30001 + offset
  FC02 Discrete Inputs:  protocol = manual_addr - 10001 + offset

Offset corrects for any difference between the printed manual address and
what the DTI actually serves. Verify via agent.py --verify-addr.
"""
import logging
from typing import Any, Optional

from modbus_client import ModbusClient, ModbusError

log = logging.getLogger(__name__)


def _to_protocol_fc04(manual_addr: int, offset: int) -> int:
    return manual_addr - 30001 + offset


def _to_protocol_fc02(manual_addr: int, offset: int) -> int:
    return manual_addr - 10001 + offset


def _read_block_fc04(client: ModbusClient, start_manual: int, end_manual: int,
                     offset: int) -> Optional[dict[str, int]]:
    """Read contiguous FC04 Input Registers.
    Returns {str(manual_addr): raw_unsigned_value} or None on error.
    """
    count = end_manual - start_manual + 1
    proto_start = _to_protocol_fc04(start_manual, offset)
    try:
        values = client.read_input_registers(proto_start, count)
        return {str(start_manual + i): v for i, v in enumerate(values)}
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


def read_all_raw(client: ModbusClient, cfg: dict[str, Any]) -> dict[str, int]:
    """
    Read all registers and return raw unsigned 16-bit integers.
    Keys are manual address strings (e.g. "30602").
    Missing registers are omitted (not None) so backend can distinguish
    between "not read" and "read as zero".
    """
    offset = cfg["dti"]["address_offset"]
    raw: dict[str, int] = {}

    # FC02 discrete inputs
    for manual_addr in [11004, 11809]:    # temp_unit_flag, ega_online
        val = _read_single_fc02(client, manual_addr, offset)
        if val is not None:
            raw[str(manual_addr)] = val

    # FC04 block 1: 30601–30609
    b1 = _read_block_fc04(client, 30601, 30609, offset)
    if b1:
        raw.update(b1)

    # FC04 block 2: 30611–30618 (30610 undocumented, skipped)
    b2 = _read_block_fc04(client, 30611, 30618, offset)
    if b2:
        raw.update(b2)

    # Optional: analog I/O for fuel flow (31561)
    ff_cfg = cfg.get("register_map", {}).get("fuel_flow", {})
    if ff_cfg.get("mode") == "analog_io":
        b3 = _read_block_fc04(client, 31561, 31561, offset)
        if b3:
            raw.update(b3)

    return raw


def read_startup_flags(client: ModbusClient, cfg: dict[str, Any]) -> int:
    """Read temperature unit flag at startup for logging only. 0=°C, 1=°F."""
    offset = cfg["dti"]["address_offset"]
    flag = _read_single_fc02(client, 11004, offset)
    if flag is None:
        log.warning("Could not read temp unit flag; assuming °C")
        return 0
    log.info("Temperature unit flag: %s", "°F" if flag else "°C")
    return flag


# ------------------------------------------------------------------ #
# CLI helper: verify offset                                           #
# ------------------------------------------------------------------ #

def read_single_address(client: ModbusClient, manual_addr: int,
                        offset: int, fc: int = 4) -> None:
    """Print raw value for a single manual address."""
    if fc == 4:
        proto = _to_protocol_fc04(manual_addr, offset)
        try:
            vals = client.read_input_registers(proto, 1)
            raw = vals[0]
            signed = raw if raw < 0x8000 else raw - 0x10000
            print(f"FC04  manual={manual_addr}  offset={offset}  "
                  f"protocol={proto}  raw={raw}  signed={signed}")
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
