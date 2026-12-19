# Portable Boiler Emission Survey Kit – Remote Data Monitoring

Hệ thống thu thập và giám sát dữ liệu khí thải lò hơi từ xa, dành cho khảo sát nội bộ.

## Kiến trúc

```
[EGA EVO + Flowmeter] → [DTI80100] → [GL-X3000] ──HTTPS──► [Backend/Render] → [Turso] → [Frontend/Render]
     Zone 1 (LAN – Boiler Room)      Zone 2 (Internet)        Zone 3 (Cloud – Free Tier)
```

## Trạng thái

| Layer | Trạng thái | Ghi chú |
|-------|-----------|---------|
| Backend (FastAPI) | ✅ Xong, test local | Cần deploy Render + Turso |
| Frontend (React) | ✅ Xong, test local | Mock mode đang bật |
| Router script | ⏳ Chưa làm | Chờ manual DTI80100 |

## Chạy local nhanh

### Backend
```bash
cd backend
py -V:Astral\CPython3.11.15 -m venv .venv   # Windows, dùng Python 3.11
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
cp .env.example .env          # VITE_API_BASE_URL=http://localhost:8000
npm install
npm run dev
```

Mở http://localhost:3000 → Settings → tắt Mock Mode → nhập API key `dev-insecure-key` → Test Live API.

## Cấu trúc thư mục

| Folder | Mô tả |
|--------|-------|
| `backend/` | FastAPI REST API, migrations, services |
| `frontend/` | React 19 + Vite dashboard, 4 screens |
| `router-script/` | Python script cho GL.iNet GL-X3000 (TODO) |
| `docs/` | Register map DTI80100, kiến trúc |
| `.kiro/steering/` | Rules tự động inject vào Kiro |
| `.epic-workflows/` | Epic tracking Initiative→Epic→Phase→Step |

## Env vars cần thiết

### Backend (`.env` hoặc Render env vars)
```
TURSO_DATABASE_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=your-token
API_KEY=strong-random-key
APP_ENV=production
```

### Frontend (`.env`)
```
VITE_API_BASE_URL=https://your-backend.onrender.com
```

## Lưu ý quan trọng
- **Modbus TCP chỉ chạy trong LAN** – không bao giờ mở port 502 ra Internet
- **Register map DTI80100** còn placeholder – xem `docs/register-map.md`
- **`libsql-experimental`** không có wheel Windows – dev dùng `sqlite3`, prod dùng `requirements-prod.txt`
- **Render free** ngủ sau 15 phút – router script có retry tự động
