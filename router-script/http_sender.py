"""
http_sender.py – HTTPS POST readings to the cloud backend.

Behaviour:
  - POST /api/readings with X-API-Key header.
  - 200/201 → success.
  - 409      → duplicate (treat as success, do not buffer).
  - 401/403  → auth failure: log clearly, back off long, do NOT buffer.
  - 5xx / timeout → buffer and retry with backoff.
  - Long timeout (default 60s) to survive Render free-tier cold start.

Standard library only: urllib.request, ssl.
"""
import json
import logging
import ssl
import time
import urllib.error
import urllib.request
from typing import Any, Optional

log = logging.getLogger(__name__)

# HTTP status codes treated as "sent OK" (do not buffer)
_OK_CODES     = {200, 201}
_DEDUP_CODES  = {409}
_AUTH_CODES   = {401, 403}


class HttpSender:
    def __init__(self, url: str, api_key: str, timeout_s: float,
                 retry_backoff_s: float, auth_fail_backoff_s: float):
        self.url              = url
        self.api_key          = api_key
        self.timeout_s        = timeout_s
        self.retry_backoff_s  = retry_backoff_s
        self.auth_fail_s      = auth_fail_backoff_s
        self._ssl_ctx         = ssl.create_default_context()

    def send_one(self, payload: dict[str, Any]) -> str:
        """
        Try to POST one reading.
        Returns:
          "ok"       – accepted by backend
          "dedup"    – duplicate (409), skip silently
          "auth"     – 401/403, do not buffer
          "error"    – network / 5xx, should buffer
        """
        body = json.dumps(payload, default=str).encode("utf-8")
        req  = urllib.request.Request(
            self.url,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "X-API-Key": self.api_key,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_s,
                                        context=self._ssl_ctx) as resp:
                code = resp.getcode()
                if code in _OK_CODES:
                    return "ok"
                log.warning("Unexpected HTTP %d for %s", code, payload.get("recorded_at"))
                return "error"

        except urllib.error.HTTPError as exc:
            if exc.code in _DEDUP_CODES:
                log.debug("Duplicate: %s", payload.get("recorded_at"))
                return "dedup"
            if exc.code in _AUTH_CODES:
                log.error("AUTH FAILURE HTTP %d: check API key; backing off %.0fs",
                          exc.code, self.auth_fail_s)
                time.sleep(self.auth_fail_s)
                return "auth"
            log.warning("HTTP %d sending %s; will buffer", exc.code,
                        payload.get("recorded_at"))
            return "error"

        except (urllib.error.URLError, OSError, TimeoutError) as exc:
            log.warning("Send failed (%s); will buffer", exc)
            return "error"

    def send_batch(self, readings: list[dict[str, Any]]) -> tuple[list[dict], str]:
        """
        Send a batch one-by-one (oldest first).
        Returns (successfully_sent, status) where status is "ok", "auth", or "error".
        Stops on first auth or consecutive error.
        """
        sent = []
        for r in readings:
            result = self.send_one(r)
            if result in ("ok", "dedup"):
                sent.append(r)
            elif result == "auth":
                return sent, "auth"
            else:
                return sent, "error"
        return sent, "ok"
