# Emission Survey Kit – Agent Quick Reference

Hệ thống thu thập khí thải lò hơi từ xa. Router GL-X3000 đọc DTI qua Modbus TCP (LAN) → POST HTTPS → FastAPI backend (Render) → Turso DB → React frontend.

## Stack

| Layer         | Tech                       | Status   |
|---------------|----------------------------|----------|
| Router script | Python 3 + socket          | ⏳ TODO  |
| Backend       | FastAPI 0.111 + Python 3.11| ✅ Local |
| Database      | sqlite3 (dev) / Turso (prod)| ✅ Local |
| Frontend      | React 19 + Vite 8          | ✅ Local |

## Servers đang chạy (dev)
- Backend:  http://localhost:8000  (uvicorn --reload)
- Frontend: http://localhost:3000  (vite dev)
- API key dev: `dev-insecure-key`

## Mock Mode
Frontend mặc định `mockMode: true` → data giả từ `mockGenerator.ts`, không gọi backend.
Tắt mock: Settings → Mock Mode OFF → nhập API key → Test Live API.

## API endpoints

| Method | Path | Auth | Ghi chú |
|--------|------|------|---------|
| GET | /health | - | |
| GET | /api/kits | - | last_seen từ readings |
| POST | /api/readings | X-API-Key | router script gửi |
| GET | /api/readings | - | ?kit_id= &from= &to= &step= |
| GET | /api/readings/latest | - | ?kit_id= |
| GET | /api/reports/excel | - | download .xlsx |
| GET | /api/reports/csv | - | download .csv |
| GET | /api/sessions | - | ?kit_id= |
| POST | /api/sessions | X-API-Key | |
| POST | /api/sessions/:id/stop | X-API-Key | |

## Field name mapping (quan trọng)

| Router gửi | DB lưu | Backend trả frontend |
|------------|--------|---------------------|
| recorded_at | recorded_at | **ts** |
| o2_pct | o2_pct | **o2** |
| co_ppm | co_ppm | **co** |
| co2_pct | co2_pct | **co2** |
| nox_ppm | nox_ppm | **nox** |
| flue_temp_c | flue_temp_c | **flue_temp** |
| fuel_flow | fuel_flow | fuel_flow |

## Code patterns

### FastAPI endpoint
```python
@router.get("", response_model=list[ReadingResponse])
async def get_readings(kit_id: str, db: Any = Depends(get_db)) -> list[ReadingResponse]:
    return readings_service.query(db, kit_id)
```

### Router script – Modbus socket thô
```python
def read_holding_registers(ip, port, unit_id, start, count, timeout):
    request = struct.pack(">HHHBBHH", 1, 0, 6, unit_id, 0x03, start, count)
    with socket.create_connection((ip, port), timeout=timeout) as s:
        s.sendall(request)
        resp = s.recv(256)
    byte_count = resp[8]
    return list(struct.unpack(f">{byte_count//2}H", resp[9:9+byte_count]))
```

### Router script – POST với buffer
```python
from collections import deque
buffer: deque = deque(maxlen=720)   # ~1h @ 5s poll

def send_or_buffer(url, api_key, payload, timeout):
    try:
        req = urllib.request.Request(url, json.dumps(payload).encode(), method="POST")
        req.add_header("X-API-Key", api_key)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            if r.status in (200, 201, 409): return True
    except Exception:
        buffer.append(payload)
        return False
```

## Files quan trọng

| File | Vai trò |
|------|---------|
| `backend/app/main.py` | FastAPI entry, router registration |
| `backend/app/core/database.py` | Dual-mode DB (sqlite3/libsql) |
| `backend/app/services/readings_service.py` | insert + query + get_latest |
| `backend/migrations/001_init.sql` | Schema readings + kits |
| `backend/migrations/002_sessions.sql` | Schema sessions |
| `frontend/src/api/client.ts` | BoilerApiClient (fetch + mock + wake retry) |
| `frontend/src/api/mockGenerator.ts` | Fake data khi mockMode=true |
| `frontend/src/config/appConfig.ts` | VITE_API_BASE_URL, DEFAULT_SETTINGS |
| `frontend/src/types/telemetry.ts` | Tất cả TypeScript interfaces |
| `router-script/config.example.json` | Template config router |
| `docs/register-map.md` | DTI80100 Modbus map (PLACEHOLDER) |

## Điểm chú ý
- Register map DTI80100 còn **PLACEHOLDER** – không tự điền
- `libsql-experimental` không có wheel Windows → dev dùng sqlite3
- Render free ngủ sau 15 phút → router timeout 30s, retry
- `config.json` và `.env` không bao giờ commit
