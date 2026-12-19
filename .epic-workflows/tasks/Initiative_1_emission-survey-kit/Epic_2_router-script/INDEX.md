# Epic 2: Router Script
**Status**: Not Started  
**Updated**: 2024-01-01  
**Parent**: Initiative_1_emission-survey-kit

## Business Goal
Dữ liệu tự động chạy từ thiết bị đo đến cloud mà không cần thao tác thủ công của kỹ sư.

## Technical Goal
Python script trên GL-X3000 (OpenWrt, 512MB RAM) poll DTI qua Modbus TCP, scale giá trị, POST HTTPS lên backend mỗi 3–5s. Buffer RAM khi offline, flush theo thứ tự khi có mạng lại. Tự restart qua procd.

## Subtasks

| Type  | No | Name                | Status      |
|-------|----|---------------------|-------------|
| Phase | 1  | modbus-client-mock  | Not Started |
| Phase | 2  | http-sender-buffer  | Not Started |
| Phase | 3  | poll-dti-integration| Not Started |
| Phase | 4  | procd-deploy-router | Not Started |

## Assumptions & Blockers
- ⚠️ Register map DTI80100 còn PLACEHOLDER → Phase 1-3 dùng mock, Phase 4 cần manual
- ⚠️ Chưa xác nhận `opkg install python3-light` trên firmware GL.iNet cụ thể

## Acceptance Criteria
- [ ] Script đọc mock DTI thành công, scale đúng giá trị
- [ ] POST lên backend local thành công
- [ ] Buffer lưu đúng khi backend ngủ, flush đúng thứ tự khi online lại
- [ ] RAM usage < 50MB khi chạy ổn định
- [ ] procd restart script trong vòng 5s sau khi process chết
- [ ] Không ghi flash khi chỉ lỗi tạm thời (< 10 phút)
