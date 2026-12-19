# Initiative 1: Emission Survey Kit
**Status**: In Progress  
**Updated**: 2026-12-19

## Business Goal
Kỹ sư xem dữ liệu khí thải lò hơi realtime từ bất kỳ đâu và xuất báo cáo khảo sát – không cần có mặt tại site.

- **Business Impact**: Giảm thời gian xử lý số liệu sau khảo sát từ vài ngày xuống tức thời
- **User Value**: Xem live trên điện thoại tại site, sếp xem từ văn phòng
- **Success Metrics**: Data hiển thị < 10s sau đo, xuất báo cáo < 30s, uptime > 95% giờ khảo sát
- **Scope**: Demo nội bộ, không phải hệ thống CEMS pháp lý

## Technical Goal
Router GL-X3000 tự động poll DTI qua Modbus TCP và push HTTPS lên cloud, không cần laptop hay gateway thêm.

## Subtasks

| Type | No | Name              | Status        |
|------|----|-------------------|---------------|
| Epic | 1  | backend-api       | ✅ In Progress (Phase 1-4 done, Phase 5 TODO) |
| Epic | 2  | router-script     | ⏳ Not Started (blocker: manual DTI80100) |
| Epic | 3  | frontend          | ✅ Done (local), cần test live mode |

## Thứ tự làm tiếp
1. Epic 1 Phase 5: Deploy Render + Turso
2. Test frontend live mode
3. Epic 2: Router script (khi có manual DTI80100)
