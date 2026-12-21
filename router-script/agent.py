"""
agent.py – Main poll loop for the Boiler Emission Survey Kit router agent.

Usage:
  python agent.py [--config config.json] [--verify-addr 30602] [--offset 0] [--fc 4]

The --verify-addr flag reads one manual address and prints the raw value,
so you can confirm the address_offset against the DTI Modbus Diagnostics screen.
"""
import argparse
import datetime
import logging
import os
try:
    import resource as _resource_mod
    _HAS_RESOURCE = True
except ImportError:
    _HAS_RESOURCE = False  # Windows
import signal
import sys
import time

import config as cfg_module
import decoder
import http_sender as sender_module
from buffer import ReadingBuffer
from modbus_client import ModbusClient
from session_checker import SessionChecker

# ------------------------------------------------------------------ #
# Logging – plain timestamps, stdout for OpenWrt logread              #
# ------------------------------------------------------------------ #
logging.basicConfig(
    stream=sys.stdout,
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
log = logging.getLogger("agent")

_running = True


def _handle_sigterm(signum, frame):  # noqa: ANN001
    global _running
    log.info("SIGTERM received; shutting down cleanly")
    _running = False


signal.signal(signal.SIGTERM, _handle_sigterm)
signal.signal(signal.SIGINT,  _handle_sigterm)


# ------------------------------------------------------------------ #
# Helpers                                                              #
# ------------------------------------------------------------------ #

def _utc_now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%M:%S.%f"
    )[:-3] + "Z"


def _rss_mb() -> float:
    """Resident set size in MB (Linux /proc; fallback to resource module; 0 on Windows)."""
    try:
        with open("/proc/self/status") as f:
            for line in f:
                if line.startswith("VmRSS:"):
                    return int(line.split()[1]) / 1024.0
    except OSError:
        pass
    if _HAS_RESOURCE:
        try:
            kb = _resource_mod.getrusage(_resource_mod.RUSAGE_SELF).ru_maxrss
            return kb / 1024.0
        except Exception:
            pass
    return 0.0


def _build_reading(kit_id: str, ts: str, raw_registers: dict) -> dict:
    """Build the payload sent to backend: kit_id, timestamp, raw register dict."""
    return {
        "kit_id":      kit_id,
        "recorded_at": ts,
        "registers":   raw_registers,   # {manual_addr_str: raw_int}
    }


# ------------------------------------------------------------------ #
# Main loop                                                            #
# ------------------------------------------------------------------ #

def run(cfg: dict) -> None:
    kit_id   = cfg["kit_id"]
    dti_cfg  = cfg["dti"]
    buf_cfg  = cfg["buffer"]
    poll_s   = cfg["poll_interval_s"]
    mem_int  = cfg["log_memory_interval_s"]
    sess_int = cfg.get("session_poll_interval_s", 10)

    client = ModbusClient(
        host              = dti_cfg["host"],
        port              = dti_cfg["port"],
        unit_id           = dti_cfg["unit_id"],
        connect_timeout   = dti_cfg["connect_timeout_s"],
        recv_timeout      = dti_cfg["recv_timeout_s"],
        reconnect_backoff = dti_cfg["reconnect_backoff_s"],
    )

    buffer = ReadingBuffer(
        path       = buf_cfg["path"],
        max_lines  = buf_cfg["max_lines"],
        batch_size = buf_cfg["send_batch_size"],
    )

    sender = sender_module.HttpSender(
        url              = cfg["backend"]["url"],
        api_key          = cfg["backend"]["api_key"],
        timeout_s        = cfg["backend"]["timeout_s"],
        retry_backoff_s  = cfg["backend"]["retry_backoff_s"],
        auth_fail_backoff_s = cfg["backend"]["auth_fail_backoff_s"],
    )

    session = SessionChecker(
        base_url        = cfg["backend"]["url"],
        kit_id          = kit_id,
        timeout_s       = cfg["backend"]["timeout_s"],
        poll_interval_s = sess_int,
    )

    # Read temperature unit flag once at startup
    temp_flag = decoder.read_startup_flags(client, cfg)

    # Check session state immediately on startup
    session.force_refresh()

    last_mem_log = time.monotonic()
    log.info("Agent started: kit_id=%s poll=%.1fs session_poll=%.1fs",
             kit_id, poll_s, sess_int)

    while _running:
        cycle_start = time.monotonic()

        # -- 0. Refresh session state (non-blocking, rate-limited) --------
        session.refresh_if_due()

        # -- 1. Flush buffered readings (only when armed) ------------------
        if session.armed and not buffer.is_empty():
            batch = buffer.pop_batch()
            log.info("Resending %d buffered reading(s)…", len(batch))
            sent, status = sender.send_batch(batch)
            if sent:
                buffer.confirm_sent(sent)
                log.info("Resent %d, buffer now %d", len(sent), buffer.size())
            if status == "auth":
                pass

        # -- 2. Poll DTI ---------------------------------------------------
        ts = _utc_now()
        try:
            raw_registers = decoder.read_all_raw(client, cfg)
        except Exception as exc:
            log.error("Unexpected read error: %s", exc)
            raw_registers = {}

        # -- 3. Skip push if no active session ----------------------------
        if not session.armed:
            log.debug("No active session – data not pushed")
        else:
            reading = _build_reading(kit_id, ts, raw_registers)

            # -- 4. Send new reading ---------------------------------------
            result = sender.send_one(reading)
            if result == "error":
                log.warning("Send failed; buffering (buffer=%d)", buffer.size() + 1)
                buffer.push(reading)
            elif result == "ok":
                log.debug("Sent OK: %s", ts)

        # -- 5. Periodic memory log ----------------------------------------
        now = time.monotonic()
        if now - last_mem_log >= mem_int:
            log.info("Memory: %.1f MB  Buffer: %d readings  Armed: %s",
                     _rss_mb(), buffer.size(), session.armed)
            last_mem_log = now

        # -- 6. Sleep remainder of poll interval ---------------------------
        elapsed = time.monotonic() - cycle_start
        sleep_s = max(0.0, poll_s - elapsed)
        slept = 0.0
        while slept < sleep_s and _running:
            time.sleep(min(0.5, sleep_s - slept))
            slept += 0.5

    client.close()
    log.info("Agent stopped cleanly")


# ------------------------------------------------------------------ #
# Entry point                                                          #
# ------------------------------------------------------------------ #

def main() -> None:
    parser = argparse.ArgumentParser(description="Boiler Emission Survey Kit – Router Agent")
    parser.add_argument("--config",      default="config.json", help="Path to config file")
    parser.add_argument("--verify-addr", type=int,  default=None,
                        help="Read a single manual address and exit (for offset verification)")
    parser.add_argument("--offset",      type=int,  default=None,
                        help="Address offset to use with --verify-addr (overrides config)")
    parser.add_argument("--fc",          type=int,  default=4, choices=[2, 4],
                        help="Function code for --verify-addr (2=Discrete, 4=Input Reg)")
    args = parser.parse_args()

    cfg = cfg_module.load(args.config)

    if args.verify_addr is not None:
        dti = cfg["dti"]
        offset = args.offset if args.offset is not None else dti["address_offset"]
        client = ModbusClient(
            host              = dti["host"],
            port              = dti["port"],
            unit_id           = dti["unit_id"],
            connect_timeout   = dti["connect_timeout_s"],
            recv_timeout      = dti["recv_timeout_s"],
            reconnect_backoff = dti["reconnect_backoff_s"],
        )
        decoder.read_single_address(client, args.verify_addr, offset, args.fc)
        client.close()
        sys.exit(0)

    run(cfg)


if __name__ == "__main__":
    main()
