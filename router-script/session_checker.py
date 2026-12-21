"""
session_checker.py – Poll backend for active survey session.

Agent only pushes readings when a session is running (end_ts is null).
This prevents filling the DB with data collected before the probe is
inserted into the flue stack.

Standard library only: urllib.request, ssl, json.
"""
import json
import logging
import ssl
import time
import urllib.error
import urllib.request

log = logging.getLogger(__name__)


class SessionChecker:
    def __init__(self, base_url: str, kit_id: str,
                 timeout_s: float, poll_interval_s: float):
        """
        base_url        – backend base URL (no trailing slash)
        kit_id          – e.g. "kit-001"
        timeout_s       – HTTP request timeout
        poll_interval_s – how often to re-check for active session
        """
        # Strip /api/readings suffix if caller passed full readings URL
        self._base_url = base_url.split("/api/")[0].rstrip("/")
        self._kit_id   = kit_id
        self._timeout  = timeout_s
        self._interval = poll_interval_s
        self._ssl_ctx  = ssl.create_default_context()

        self._armed          = False   # True when active session exists
        self._last_check     = 0.0     # monotonic time of last check
        self._active_session: dict | None = None

    # ------------------------------------------------------------------ #
    # Public API                                                           #
    # ------------------------------------------------------------------ #

    @property
    def armed(self) -> bool:
        """True if a survey session is currently running."""
        return self._armed

    @property
    def active_session(self) -> dict | None:
        return self._active_session

    def refresh_if_due(self) -> None:
        """Call this every poll cycle; only hits the network when interval has elapsed."""
        if time.monotonic() - self._last_check >= self._interval:
            self._check()

    def force_refresh(self) -> None:
        """Force an immediate check (e.g. on startup)."""
        self._check()

    # ------------------------------------------------------------------ #
    # Internal                                                             #
    # ------------------------------------------------------------------ #

    def _check(self) -> None:
        self._last_check = time.monotonic()
        url = f"{self._base_url}/api/sessions?kit_id={self._kit_id}"
        try:
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=self._timeout,
                                        context=self._ssl_ctx) as resp:
                sessions: list[dict] = json.loads(resp.read().decode())

            # Active session = one with end_ts == null
            active = next((s for s in sessions if s.get("end_ts") is None), None)

            if active and not self._armed:
                log.info("Session started: '%s' – agent ARMED, pushing data",
                         active.get("name", active.get("id")))
            elif not active and self._armed:
                log.info("Session ended – agent DISARMED, pausing data push")

            self._armed          = active is not None
            self._active_session = active

        except urllib.error.URLError as exc:
            # Network error: keep current armed state, log warning
            log.warning("Session check failed (%s); keeping armed=%s", exc, self._armed)
        except Exception as exc:
            log.warning("Session check error (%s); keeping armed=%s", exc, self._armed)
