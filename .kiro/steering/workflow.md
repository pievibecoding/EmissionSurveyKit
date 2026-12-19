---
inclusion: always
---

# Workflow – Quy trình làm việc với Kiro

## Phương pháp: Plan → Document → Execute → Track → Validate

### 🎯 Blueprint trước khi code
- Đọc steering files liên quan
- Nêu Business Goal + Technical Goal cụ thể, đo được
- Liệt kê file bị ảnh hưởng và interface thay đổi
- Nêu assumption và điểm chưa biết
- Chờ xác nhận nếu thay đổi nhiều layer hoặc có rủi ro
- Goal mơ hồ → DỪNG, hỏi lại trước khi làm

### 🔨 Construct
- Làm từng bước nhỏ theo thứ tự đã blueprint
- Skeleton trước, logic sau
- Tuân thủ `coding-rules.md` mọi lúc

### ✅ Validate
- Chạy build/test sau mỗi thay đổi có nghĩa
- Router script: test mock trước khi kết nối hardware
- Backend: test curl/Swagger trước khi kết nối frontend
- Frontend: kiểm tra mobile viewport

---

## Epic Tracking – Trạng thái hiện tại

```
Initiative_1_emission-survey-kit
├── Epic_1_backend-api        ✅ Phase 1-4 xong, test local pass
│   └── Phase 5: Deploy Render + Turso   ← TODO
├── Epic_2_router-script      ⏳ Chưa làm
│   ├── Blocker: manual DTI80100 (register map)
│   └── Blocker: xác nhận opkg python3-light trên GL.iNet
└── Epic_3_frontend           ✅ Done (React+Vite, mock mode)
    └── Cần: test live mode với backend thật sau khi deploy
```

## Thứ tự làm tiếp

```
Giai đoạn tiếp theo:
  [A] Deploy Render backend + kết nối Turso   (không cần hardware)
  [B] Test frontend live mode vs Render        (không cần hardware)
  [C] Router script Epic 2                     (cần manual DTI80100)
      Phase 1: modbus_client.py + mock
      Phase 2: http_sender.py + buffer
      Phase 3: poll-dti.py end-to-end
      Phase 4: procd.init + deploy router thật
```

## Quy trình debug
```
Lần 1: đọc error → xác định layer → fix → validate
Lần 2: thử variation → validate
Lần 3+: DỪNG → phân tích root cause → đổi approach → hỏi nếu cần
```

## Checklist deploy Render backend
- [ ] Tạo tài khoản Render + Turso
- [ ] Tạo DB Turso, lấy URL + auth token
- [ ] Set env vars trên Render: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `API_KEY`
- [ ] Push code lên GitHub, kết nối Render Web Service
- [ ] Build command: `pip install -r requirements-prod.txt`
- [ ] Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- [ ] Smoke test: `curl https://<app>.onrender.com/health`
- [ ] Cập nhật `VITE_API_BASE_URL` trong frontend `.env`

## Checklist trước khi deploy router thật
- [ ] Manual DTI80100 đã có, register map đã điền
- [ ] Test script với mock DTI (không cần hardware)
- [ ] `config.json` đúng IP, kit_id, API key thật
- [ ] procd.init test restart tự động
- [ ] Buffer test: tắt backend 10 phút, bật lại → data flush đúng thứ tự
- [ ] RAM < 100MB khi chạy ổn định
- [ ] Log không ghi data nhạy cảm

## Checklist demo sếp
- [ ] Warmup Render trước 5 phút (gửi request để wake)
- [ ] Có ≥ 1 ngày data thật trong DB
- [ ] Dashboard mobile OK (kiểm tra iPhone SE 375px)
- [ ] Export PDF/Excel chạy được
- [ ] Slide kiến trúc 3-zone sẵn
