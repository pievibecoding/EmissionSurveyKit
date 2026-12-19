# Epic 1: Backend API
**Status**: In Progress  
**Updated**: 2026-12-19

## Business Goal
Kỹ sư và router script có thể lưu và truy xuất dữ liệu đo qua một API tin cậy, bảo mật tối thiểu.

## Technical Goal
FastAPI trên Render nhận POST từ router, lưu Turso, trả GET cho frontend. Chống trùng bản ghi, xác thực API key.

## Subtasks

| Type  | No | Name              | Status        |
|-------|----|-------------------|---------------|
| Phase | 1  | db-schema         | ✅ Completed  |
| Phase | 2  | api-readings      | ✅ Completed  |
| Phase | 3  | api-reports       | ✅ Completed  |
| Phase | 4  | api-kits-sessions | ✅ Completed  |
| Phase | 5  | deploy-render     | Not Started   |

## Acceptance Criteria
- [x] `POST /api/readings` trả 201, lưu đúng vào Turso
- [x] `POST /api/readings` trùng `(kit_id, recorded_at)` trả 409
- [x] Request không có API key hợp lệ trả 401
- [x] `GET /api/readings?kit_id=&from=&to=` trả đúng dữ liệu
- [x] Excel export: file .xlsx tạo được, có data
- [x] CSV export: đúng header, đúng encoding utf-8-sig
- [x] 404 khi không có data trong range
- [ ] Deploy Render thành công, curl từ ngoài được
