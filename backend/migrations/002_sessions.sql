-- Migration 002: Survey sessions table

CREATE TABLE IF NOT EXISTS sessions (
    id          TEXT PRIMARY KEY,              -- e.g. "sess-1042"
    kit_id      TEXT NOT NULL,
    name        TEXT NOT NULL DEFAULT '',
    site        TEXT NOT NULL DEFAULT '',
    boiler      TEXT NOT NULL DEFAULT '',
    notes       TEXT NOT NULL DEFAULT '',
    start_ts    TEXT NOT NULL,                 -- ISO 8601 UTC
    end_ts      TEXT,                          -- NULL = session still running
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (kit_id) REFERENCES kits (kit_id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_kit_start
    ON sessions (kit_id, start_ts DESC);
