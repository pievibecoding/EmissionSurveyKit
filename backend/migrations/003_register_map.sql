-- Migration 003: Register map table + raw_registers column on readings

-- Register map: editable via API, seeded with DTI80100 defaults
CREATE TABLE IF NOT EXISTS register_map (
    manual_addr  INTEGER PRIMARY KEY,   -- e.g. 30602 (as printed in manual)
    field_name   TEXT    NOT NULL,       -- e.g. "o2_pct"  (matches payload key)
    label        TEXT    NOT NULL,       -- e.g. "Oxygen (O₂)"
    fc           INTEGER NOT NULL,       -- 2 = Discrete, 4 = Input Register
    scale        REAL    NOT NULL DEFAULT 1.0,
    signed       INTEGER NOT NULL DEFAULT 0,  -- 1 = signed 16-bit two's complement
    unit         TEXT,
    is_active    INTEGER NOT NULL DEFAULT 1,
    updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Add raw_registers column to existing readings table (safe, idempotent via app)
-- Note: SQLite does not support IF NOT EXISTS for ADD COLUMN.
-- The migration runner handles OperationalError for duplicate column gracefully.
ALTER TABLE readings ADD COLUMN raw_registers TEXT;

-- Seed default register map (Autoflame Mk8 DTI80100, manual section 9, EGA ID 1)
INSERT OR IGNORE INTO register_map (manual_addr, field_name, label, fc, scale, signed, unit) VALUES
    (11004, 'temp_unit_flag', 'Temperature Unit Flag',   2, 1.0, 0, NULL),
    (11809, 'ega_online',     'EGA Online',              2, 1.0, 0, NULL),
    (30602, 'o2_pct',         'Oxygen (O₂)',             4, 0.01, 0, '%'),
    (30603, 'co2_pct',        'Carbon Dioxide (CO₂)',    4, 0.01, 0, '%'),
    (30604, 'co_ppm',         'Carbon Monoxide (CO)',    4, 1.0,  0, 'ppm'),
    (30605, 'no_ppm',         'Nitric Oxide (NO)',       4, 1.0,  0, 'ppm'),
    (30607, 'flue_temp_c',    'Flue Gas Temperature',   4, 0.1,  1, '°C'),
    (30608, 'efficiency_ega', 'Combustion Efficiency',  4, 0.1,  0, '%'),
    (30609, 'ega_error',      'EGA Error Code',         4, 1.0,  0, NULL),
    (30612, 'ambient_temp_c', 'Ambient Temperature',    4, 1.0,  1, '°C'),
    (30614, 'nox_ppm',        'Nitrogen Oxides (NOx)',  4, 1.0,  0, 'ppm'),
    (30617, 'fuel_flow_int',  'Fuel Flow (integer)',    4, 1.0,  0, NULL),
    (30618, 'fuel_flow_dec',  'Fuel Flow (decimal×10)', 4, 1.0,  0, NULL),
    (31561, 'fuel_flow_analog','Fuel Flow (analog I/O)', 4, 1.0, 0, NULL);
