---
inclusion: always
---

# Cấu trúc thư mục dự án (thực tế)

```
EmissionSurveyKit/
│
├── .kiro/steering/                      # Rules inject vào mọi session Kiro
│   ├── project-overview.md
│   ├── coding-rules.md
│   ├── project-structure.md             # File này
│   ├── data-model.md
│   └── workflow.md
│
├── .epic-workflows/tasks/               # Epic tracking (Initiative→Epic→Phase→Step)
│   └── Initiative_1_emission-survey-kit/
│       ├── INDEX.md
│       ├── Epic_1_backend-api/INDEX.md
│       ├── Epic_2_router-script/INDEX.md
│       └── Epic_3_frontend/INDEX.md
│
├── backend/                             # FastAPI – deploy Render (Python 3.11)
│   ├── app/
│   │   ├── main.py                      # FastAPI app, CORS, lifespan migration
│   │   ├── api/routes/
│   │   │   ├── kits.py                  # GET /api/kits
│   │   │   ├── readings.py              # POST /api/readings, GET /api/readings, GET /api/readings/latest
│   │   │   ├── reports.py               # GET /api/reports/excel, GET /api/reports/csv
│   │   │   └── sessions.py              # GET/POST /api/sessions, POST /api/sessions/:id/stop
│   │   ├── core/
│   │   │   ├── config.py                # Pydantic Settings (env vars)
│   │   │   ├── database.py              # Dual-mode: sqlite3 (dev) / libsql (prod)
│   │   │   └── security.py              # X-API-Key via secrets.compare_digest
│   │   ├── models/
│   │   │   ├── kit.py                   # KitResponse
│   │   │   ├── reading.py               # ReadingCreate, ReadingResponse, ReadingCreatedResponse
│   │   │   ├── report.py                # ReportQuery
│   │   │   └── session.py               # SessionCreate, SessionResponse
│   │   └── services/
│   │       ├── kits_service.py
│   │       ├── readings_service.py
│   │       ├── reports_service.py
│   │       └── sessions_service.py
│   ├── migrations/
│   │   ├── 001_init.sql                 # readings + kits tables
│   │   └── 002_sessions.sql             # sessions table
│   ├── requirements.txt                 # Dev (sqlite3, không cần libsql)
│   ├── requirements-prod.txt            # Prod (thêm libsql-experimental)
│   └── .env.example
│
├── frontend/                            # React 19 + Vite + Tailwind – deploy Render Static
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.ts                # BoilerApiClient (REST + mock mode + wake retry)
│   │   │   └── mockGenerator.ts         # Fake data khi mockMode=true
│   │   ├── components/                  # GaugeCard, LiveChart, EmissionsSummaryTable...
│   │   ├── config/
│   │   │   └── appConfig.ts             # DEFAULT_API_BASE_URL (đọc từ VITE_API_BASE_URL)
│   │   ├── screens/                     # LiveView, SessionsView, SessionDetailView, SettingsView
│   │   ├── types/
│   │   │   └── telemetry.ts             # Kit, Reading, SurveySession, AppSettings...
│   │   └── utils/                       # calculations, exportCsv, exportPdf, formatters
│   ├── .env                             # VITE_API_BASE_URL=http://localhost:8000 (không commit)
│   ├── .env.example                     # Template
│   ├── package.json
│   └── vite.config.ts
│
├── router-script/                       # Python script – deploy GL.iNet GL-X3000 (OpenWrt)
│   ├── poll-dti.py                      # Entry point (TODO)
│   ├── modbus_client.py                 # Đọc Modbus TCP qua socket thô (TODO)
│   ├── http_sender.py                   # POST HTTPS + buffer offline (TODO)
│   ├── procd.init                       # OpenWrt service auto-start (TODO)
│   ├── config.example.json              # Template config
│   └── README.md                        # Hướng dẫn deploy lên router (TODO)
│
├── docs/
│   ├── register-map.md                  # Modbus register map DTI80100 (PLACEHOLDER)
│   └── architecture.png                 # Sơ đồ 3-zone (TODO: copy vào đây)
│
├── render.yaml                          # Render Blueprint config (rootDir: backend)
├── AGENTS.md                            # Quick reference cho AI (patterns, file map)
├── .env.example                         # Root env template
├── .gitignore
└── README.md
```

## API Contract (Backend ↔ Frontend)

### Field names (frontend telemetry.ts ↔ backend ReadingResponse)
| Frontend | Backend DB | Ghi chú |
|----------|-----------|---------|
| `ts` | `recorded_at` | Rename khi trả response |
| `o2` | `o2_pct` | |
| `co` | `co_ppm` | |
| `co2` | `co2_pct` | |
| `nox` | `nox_ppm` | |
| `flue_temp` | `flue_temp_c` | |
| `fuel_flow` | `fuel_flow` | Giống nhau |

### Endpoints đầy đủ
```
GET  /health
GET  /api/kits
POST /api/readings              ← router script gửi lên (cần X-API-Key)
GET  /api/readings              ?kit_id= &from= &to= &limit= &step=
GET  /api/readings/latest       ?kit_id=
GET  /api/reports/excel         ?kit_id= &from_ts= &to_ts= &limit=
GET  /api/reports/csv           ?kit_id= &from_ts= &to_ts= &limit=
GET  /api/sessions              ?kit_id=
POST /api/sessions              ← cần X-API-Key
POST /api/sessions/:id/stop     ← cần X-API-Key
```

## Quy tắc tổ chức file
- Mỗi layer deploy độc lập, không import chéo
- `config.json` và `.env` không commit – chỉ commit `.example`
- Migration SQL đánh số thứ tự, không sửa file đã apply
- Mock mode chỉ dùng để demo/dev – không commit `mockMode: false` như default
