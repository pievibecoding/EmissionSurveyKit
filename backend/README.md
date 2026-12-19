# Backend – Emission Survey Kit API

FastAPI backend nhận dữ liệu từ router script và cung cấp cho frontend.

## Chạy local

```bash
cd backend

# Tạo virtualenv
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Linux/macOS

# Cài dependencies
pip install -r requirements.txt

# Cấu hình (local dùng SQLite, không cần Turso)
# Không cần file .env – mặc định dùng file:local.db

# Chạy server
uvicorn app.main:app --reload --port 8000
```

## Test nhanh bằng curl

```bash
# Health check
curl http://localhost:8000/health

# Gửi một reading (thay API key nếu đã set)
curl -X POST http://localhost:8000/api/readings \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-insecure-key" \
  -d '{
    "kit_id": "kit-001",
    "recorded_at": "2024-01-15T08:30:05.000Z",
    "o2_pct": 5.2,
    "co_ppm": 120.5,
    "co2_pct": 10.8,
    "nox_ppm": 85.0,
    "flue_temp_c": 215.3,
    "fuel_flow": 45.6,
    "fuel_unit": "L/h"
  }'

# Lấy readings
curl "http://localhost:8000/api/readings?kit_id=kit-001&limit=10"

# API docs
open http://localhost:8000/docs
```

## Cấu trúc

```
backend/
├── app/
│   ├── main.py                  # FastAPI app, lifespan, CORS
│   ├── api/routes/
│   │   └── readings.py          # POST + GET /api/readings
│   ├── core/
│   │   ├── config.py            # Pydantic settings (env vars)
│   │   ├── database.py          # libsql connection + migration runner
│   │   └── security.py          # API key validation
│   ├── models/
│   │   └── reading.py           # Pydantic request/response models
│   └── services/
│       └── readings_service.py  # Insert + query logic
├── migrations/
│   └── 001_init.sql             # Schema: readings + kits tables
├── requirements.txt
├── render.yaml
└── .env.example
```

## Deploy Render

1. Push code lên GitHub
2. Tạo Web Service trên Render, chọn repo
3. Điền env vars từ `.env.example` (giá trị thật)
4. Render tự build và deploy
