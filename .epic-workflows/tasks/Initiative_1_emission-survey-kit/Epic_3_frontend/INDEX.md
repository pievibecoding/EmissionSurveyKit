# Epic 3: Frontend Dashboard
**Status**: Not Started  
**Updated**: 2024-01-01  
**Parent**: Initiative_1_emission-survey-kit

## Business Goal
Kỹ sư xem dữ liệu realtime trên điện thoại tại site và xuất báo cáo PDF/Excel sau khảo sát.

## Technical Goal
Next.js 14 App Router trên Render. Dashboard polling 5s, biểu đồ time-series, bảng dữ liệu, xuất báo cáo. Mobile-first, responsive.

## Subtasks

| Type  | No | Name              | Status      |
|-------|----|-------------------|-------------|
| Phase | 1  | skeleton-layout   | Not Started |
| Phase | 2  | dashboard-realtime| Not Started |
| Phase | 3  | export-report     | Not Started |
| Phase | 4  | deploy-render     | Not Started |

## Acceptance Criteria
- [ ] Dashboard hiển thị đúng trên iPhone SE (375px width)
- [ ] Dữ liệu cập nhật tối đa 10s sau khi router gửi
- [ ] Biểu đồ hiển thị O2, CO, CO2, NOx, flue temp theo thời gian
- [ ] Xuất Excel có đủ cột: timestamp, kit_id, tất cả giá trị đo
- [ ] Xuất PDF có header thông tin kit + biểu đồ + bảng số liệu
- [ ] Deploy Render thành công, truy cập được từ điện thoại qua HTTPS
