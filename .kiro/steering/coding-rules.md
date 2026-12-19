---
inclusion: always
---

# Coding Rules – Áp dụng toàn bộ project

## 1. Nguyên tắc chung
- Đọc file liên quan TRƯỚC khi sửa
- Mỗi thay đổi phải build/chạy được – không để code broken
- Không thêm dependency mới mà không có lý do rõ
- Pin version cố định cho mọi package (không dùng `latest`, `^`, `~` tự do)
- Không commit `.env`, `config.json`, `local.db`, secret
- Không refactor ngoài scope được yêu cầu (YAGNI)

## 2. Đặt tên
- File/folder: `kebab-case`
- Python: `snake_case` biến/hàm, `PascalCase` class, `UPPER_SNAKE_CASE` hằng
- TypeScript: `camelCase` biến/hàm, `PascalCase` component/interface/type
- Domain terms không viết tắt lạ: `O2`, `CO`, `NOx`, `DTI`, `EGA` là OK

## 3. Backend (FastAPI / Python 3.11)
- Type hint đầy đủ, Pydantic model cho request/response
- `async def` cho endpoint
- Xác thực `X-API-Key` bằng `secrets.compare_digest` – không dùng `==`
- Chống trùng: unique `(kit_id, recorded_at)`, bắt exception trả 409
- Lỗi theo RFC 7807 (`detail` string/dict), không expose stack trace
- DB dual-mode: `sqlite3` dev (Windows), `libsql_experimental` prod (Render/Linux)
- Migration: file SQL đánh số `001_`, `002_`... chạy khi startup, không sửa file đã apply

## 4. Frontend (React 19 + Vite + TypeScript)
- **Không hardcode URL** – luôn đọc từ `VITE_API_BASE_URL` env var
- **Mock mode** (`mockMode: true`) chỉ dùng dev/demo – default trong `appConfig.ts`
  phải là `mockMode: true` để không bị lỗi khi chưa có backend
- Không dùng `any` trong TypeScript
- Fetch qua `BoilerApiClient` trong `src/api/client.ts` – không fetch trực tiếp
- Field names của `ReadingResponse` từ backend: `ts`, `o2`, `co`, `co2`, `nox`, `flue_temp`, `fuel_flow`
- Responsive mobile-first (kỹ sư xem trên điện thoại tại site)

## 5. Router Script (Python / OpenWrt GL-X3000)
- Chỉ dùng stdlib + socket thô (không framework nặng)
- Mọi kết nối có `timeout` tường minh
- Buffer offline: `deque(maxlen=720)` trong RAM, chỉ ghi flash khi lỗi kéo dài
- Config đọc từ `config.json` – không hardcode IP, kit_id, API key
- Log ra stderr với timestamp, không log data nhạy cảm
- Thoát sạch khi nhận SIGTERM (procd restart)
- **Register map DTI80100 còn PLACEHOLDER** – không tự điền số, chờ manual

## 6. Bảo mật tối thiểu
- Modbus TCP không rời LAN (Zone 1)
- API key đọc từ env var, rotate được
- HTTPS toàn bộ giao tiếp Zone 1 → Zone 3
- Frontend: API key giữ trong memory, không ghi localStorage

## 7. Debug
1. Đọc error đầy đủ
2. Xác định layer: router / backend / DB / frontend
3. Tái hiện ở môi trường nhỏ nhất (mock trước khi dùng hardware thật)
4. Fix root cause, không patch symptom
5. Thử 2 lần không được → dừng, phân tích lại từ đầu
