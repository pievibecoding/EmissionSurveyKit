"""
config.py – Load and validate agent configuration from a JSON file.
All tunables live in config.json; nothing is hardcoded here.
"""
import json
import os
import sys
from typing import Any


REQUIRED_TOP = ["kit_id", "backend", "dti", "poll_interval_s", "buffer", "register_map"]
REQUIRED_BACKEND = ["url", "api_key", "timeout_s", "retry_backoff_s", "auth_fail_backoff_s"]
REQUIRED_DTI = ["host", "port", "unit_id", "connect_timeout_s", "recv_timeout_s",
                "reconnect_backoff_s", "address_offset"]
REQUIRED_BUFFER = ["path", "max_lines", "send_batch_size"]


def _check(d: dict, keys: list[str], section: str) -> None:
    missing = [k for k in keys if k not in d]
    if missing:
        sys.exit(f"[config] Missing keys in '{section}': {missing}")


def load(path: str) -> dict[str, Any]:
    if not os.path.exists(path):
        sys.exit(f"[config] File not found: {path}")
    with open(path, encoding="utf-8") as f:
        cfg = json.load(f)
    _check(cfg, REQUIRED_TOP, "root")
    _check(cfg["backend"], REQUIRED_BACKEND, "backend")
    _check(cfg["dti"], REQUIRED_DTI, "dti")
    _check(cfg["buffer"], REQUIRED_BUFFER, "buffer")

    # Defaults for optional top-level keys
    cfg.setdefault("log_memory_interval_s", 300)
    cfg.setdefault("fuel_flow_unit", "kg/h")

    # register_map is validated lazily by decoder
    return cfg
