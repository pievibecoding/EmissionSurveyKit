---
inclusion: always
---

# Data Model – Schema, API Contract & Modbus Register Map

## 1. Database Schema (SQLite / Turso)

### Bảng `kits`
```sql
CREATE TABLE kits (
    kit_id     TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    location   TEXT,
    fuel_type  TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    is_active  INTEGER NOT NULL DEFAULT 1
);
```

### Bảng `readings` – migration 001
```sql
CREATE TABLE readings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kit_id      TEXT    NOT NULL,
    recorded_at TEXT    NOT NULL,           -- ISO 8601 UTC (từ router)
    received_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    o2_pct      REAL,
    co_ppm      REAL,
    co2_pct     REAL,
    nox_ppm     REAL,
    flue_temp_c REAL,
    fuel_flow   REAL,
    fuel_unit   TEXT,
    raw_json    TEXT,
    UNIQUE (kit_id, recorded_at),
    FOREIGN KEY (kit_id) REFERENCES kits (kit_id)
);
CREATE INDEX idx_readings_kit_time ON readings (kit_id, recorded_at DESC);
```

### Bảng `sessions` – migration 002
```sql
CREATE TABLE sessions (
    id         TEXT PRIMARY KEY,
    kit_id     TEXT NOT NULL,
    name       TEXT NOT NULL DEFAULT '',
    site       TEXT NOT NULL DEFAULT '',
    boiler     TEXT NOT NULL DEFAULT '',
    notes      TEXT NOT NULL DEFAULT '',
    start_ts   TEXT NOT NULL,
    end_ts     TEXT,                        -- NULL = đang chạy
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (kit_id) REFERENCES kits (kit_id)
);
```

---

## 2. API Contract – Router Script → Backend

### POST `/api/readings` (router gửi lên)
```json
{
  "kit_id": "kit-001",
  "recorded_at": "2024-01-15T08:30:05.123Z",
  "o2_pct": 5.2,
  "co_ppm": 120.5,
  "co2_pct": 10.8,
  "nox_ppm": 85.0,
  "flue_temp_c": 215.3,
  "fuel_flow": 45.6,
  "fuel_unit": "L/h"
}
```
Header: `X-API-Key: <key>` | Response: `201 {"status":"ok","id":1}` | Trùng: `409`

---

## 3. API Contract – Backend → Frontend

### ReadingResponse (field names khớp frontend `telemetry.ts`)
```json
{
  "id": 1,
  "kit_id": "kit-001",
  "ts": "2024-01-15T08:30:05Z",
  "received_at": "2024-01-15T08:30:06Z",
  "o2": 5.2,
  "co": 120.5,
  "co2": 10.8,
  "nox": 85.0,
  "flue_temp": 215.3,
  "fuel_flow": 45.6,
  "fuel_unit": "L/h"
}
```

### KitResponse
```json
{ "kit_id": "kit-001", "name": "Kit 01 – Dev/Test", "last_seen": "2024-01-15T08:30:05Z" }
```

### SessionResponse
```json
{
  "id": "sess-abc12345",
  "kit_id": "kit-001",
  "name": "Morning Survey",
  "site": "Factory A",
  "boiler": "Boiler-01",
  "notes": "",
  "start_ts": "2024-01-15T08:00:00Z",
  "end_ts": null
}
```

---

## 4. Modbus Register Map – DTI80100

> ⚠️ **PLACEHOLDER** – Phải lấy từ manual Autoflame DTI80100 chính thức.
> Không dùng bảng "phổ biến" từ nguồn không xác thực.
> Khi có manual: cập nhật bảng dưới + `router-script/config.example.json`

### Cấu hình kết nối
- IP: đọc từ `config.json` (mặc định `192.168.1.80`)
- Port: `502`
- Unit ID: `1` (cần xác nhận)
- Function code: `0x03` Read Holding Registers

### Register map (TBD)
| Địa chỉ | Field       | Đơn vị | Scale | Kiểu     |
|---------|-------------|--------|-------|----------|
| TBD     | O2          | %      | TBD   | INT16    |
| TBD     | CO          | ppm    | TBD   | INT16    |
| TBD     | CO2         | %      | TBD   | INT16    |
| TBD     | NOx         | ppm    | TBD   | INT16    |
| TBD     | Flue Temp   | °C     | TBD   | INT16    |
| TBD     | Fuel Flow   | TBD    | TBD   | INT16    |

> `address` là 0-based. Nếu manual dùng 4xxxx notation thì trừ 40001.
