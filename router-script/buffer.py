"""
buffer.py – Persistent JSON-lines buffer for offline readings.

Design:
  - In-memory deque is the primary buffer (fast, no disk wear).
  - Writes to disk ONLY when a send fails (not on every reading).
  - On startup, loads any existing disk buffer into memory.
  - Hard cap: when full, oldest lines are dropped.
  - Dedup key: kit_id + recorded_at (timestamp).
  - Resend oldest-first in configurable batch sizes.
"""
import json
import logging
import os
from collections import deque
from typing import Optional

log = logging.getLogger(__name__)


class ReadingBuffer:
    def __init__(self, path: str, max_lines: int, batch_size: int):
        self.path = path
        self.max_lines = max_lines
        self.batch_size = batch_size
        self._queue: deque[dict] = deque()
        self._seen: set[str] = set()   # dedup keys in memory
        self._load_from_disk()

    # ------------------------------------------------------------------ #
    # Public API                                                           #
    # ------------------------------------------------------------------ #

    def push(self, reading: dict) -> None:
        """Add a reading to the buffer (called on send failure)."""
        key = self._key(reading)
        if key in self._seen:
            log.debug("Buffer: duplicate skipped %s", key)
            return
        while len(self._queue) >= self.max_lines:
            dropped = self._queue.popleft()
            self._seen.discard(self._key(dropped))
            log.warning("Buffer full: dropped oldest reading %s", self._key(dropped))
        self._queue.append(reading)
        self._seen.add(key)
        self._flush_to_disk()

    def pop_batch(self) -> list[dict]:
        """Return up to batch_size oldest readings (not removed yet)."""
        return list(self._queue)[:self.batch_size]

    def confirm_sent(self, readings: list[dict]) -> None:
        """Remove successfully sent readings from buffer."""
        keys = {self._key(r) for r in readings}
        new_queue: deque[dict] = deque()
        for item in self._queue:
            if self._key(item) not in keys:
                new_queue.append(item)
            else:
                self._seen.discard(self._key(item))
        self._queue = new_queue
        self._flush_to_disk()

    def size(self) -> int:
        return len(self._queue)

    def is_empty(self) -> bool:
        return len(self._queue) == 0

    # ------------------------------------------------------------------ #
    # Disk persistence                                                     #
    # ------------------------------------------------------------------ #

    def _flush_to_disk(self) -> None:
        try:
            tmp = self.path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                for item in self._queue:
                    f.write(json.dumps(item, default=str) + "\n")
            os.replace(tmp, self.path)
        except OSError as exc:
            log.error("Buffer flush failed: %s", exc)

    def _load_from_disk(self) -> None:
        if not os.path.exists(self.path):
            return
        loaded = 0
        try:
            with open(self.path, encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        item = json.loads(line)
                        key = self._key(item)
                        if key not in self._seen:
                            self._queue.append(item)
                            self._seen.add(key)
                            loaded += 1
                    except json.JSONDecodeError:
                        pass
            log.info("Buffer loaded %d readings from %s", loaded, self.path)
        except OSError as exc:
            log.warning("Buffer load failed: %s", exc)

    @staticmethod
    def _key(reading: dict) -> str:
        return f"{reading.get('kit_id', '')}|{reading.get('recorded_at', '')}"
