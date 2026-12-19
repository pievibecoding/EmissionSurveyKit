---
inclusion: always
---

# Project: Portable Boiler Emission Survey Kit – Remote Data Monitoring

## Mục tiêu
Bộ kit khảo sát lò hơi cầm tay thu thập dữ liệu khí thải (O2, CO, CO2, NOx, nhiệt độ khói) và lưu lượng nhiên liệu, tự động đẩy lên cloud, kỹ sư xem realtime và xuất báo cáo PDF/Excel. Mục đích nội bộ, không phải hệ thống CEMS pháp lý.

## Kiến trúc 3 zone

```
ZONE 1 (Site Kit – Boiler Room)
  EGA EVO (Autoflame Mk8)         → đo O2, CO, CO2, NOx, flue temp
  Universal I/O Module (Mk8)      → nhận tín hiệu 4–20mA / pulse từ flowmeter
  DTI (Autoflame Mk8 DTI80100)    → data gateway, Modbus TCP server (port 502)
  Flowmeter                       → đo lưu lượng nhiên liệu
  GL.iNet GL-X3000 (5G/4G router) → chạy router script, kết nối Internet qua SIM

ZONE 2 (Internet)
  HTTPS POST mỗi 3–5 giây (TLS, Modbus TCP không rời LAN)

ZONE 3 (Cloud – Demo free tier)
  Backend  : FastAPI trên Render (REST API)
  Database : Turso (SQLite/libSQL) – dev dùng sqlite3 local
  Frontend : React 19 + Vite trên Render Static
```

## Data flow
EGA + Flowmeter → DTI → Router script (Modbus TCP, LAN) → HTTPS POST → Backend → DB → Frontend → Điện thoại / Laptop kỹ sư

## Thiết bị phần cứng (cố định)
- Autoflame Mk8 EGA EVO
- Autoflame Mk8 Universal I/O Module
- Autoflame Mk8 DTI (DTI80100) – Modbus TCP tại 192.168.x.80:502
- GL.iNet GL-X3000 (OpenWrt, 512MB RAM, 8GB eMMC, dual-SIM 5G/4G)

## Stack phần mềm
| Layer         | Công nghệ                           | Môi trường          |
|---------------|-------------------------------------|---------------------|
| Router script | Python 3 (stdlib socket)            | OpenWrt GL-X3000    |
| Backend       | FastAPI 0.111 + Python 3.11         | Render (free)       |
| Database      | sqlite3 (dev) / Turso libSQL (prod) | local / Turso free  |
| Frontend      | React 19 + Vite 8 + Tailwind 4      | Render Static (free)|

## Trạng thái hiện tại
| Layer    | Trạng thái          | Ghi chú |
|----------|---------------------|---------|
| Backend  | ✅ Done, test local | Cần deploy Render + kết nối Turso |
| Frontend | ✅ Done, test local | Mock mode đang bật; cần tắt khi dùng thật |
| Router   | ⏳ Chưa làm        | Cần manual DTI80100 để điền register map |

## Giới hạn môi trường demo
- Render free: ngủ sau 15 phút → router script timeout 30s, retry tự động
- Turso free: đủ cho ≤ 500 reading/ngày/kit
- GL-X3000: RAM 512MB – không cài package thừa
- `libsql-experimental` không có wheel Windows → dev dùng sqlite3, prod dùng libsql
