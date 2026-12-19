-- Migration 001: Initial schema
-- Turso / libSQL (SQLite dialect)

CREATE TABLE IF NOT EXISTS kits (
    kit_id     TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    location   TEXT,
    fuel_type  TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    is_active  INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS readings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kit_id      TEXT    NOT NULL,
    recorded_at TEXT    NOT NULL,
    received_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    -- EGA EVO measurements
    o2_pct      REAL,
    co_ppm      REAL,
    co2_pct     REAL,
    nox_ppm     REAL,
    flue_temp_c REAL,

    -- Flowmeter via Universal I/O Module
    fuel_flow   REAL,
    fuel_unit   TEXT,

    -- Raw payload for debugging
    raw_json    TEXT,

    UNIQUE (kit_id, recorded_at),
    FOREIGN KEY (kit_id) REFERENCES kits (kit_id)
);

CREATE INDEX IF NOT EXISTS idx_readings_kit_time
    ON readings (kit_id, recorded_at DESC);

-- Seed a default kit for development/testing
INSERT OR IGNORE INTO kits (kit_id, name, location, fuel_type)
VALUES ('kit-001', 'Kit 01 – Dev/Test', 'Lab', 'diesel');
