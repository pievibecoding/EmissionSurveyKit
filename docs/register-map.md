# Modbus Register Map – Autoflame DTI80100

> ⚠️ **CHƯA XÁC NHẬN** – Bảng này cần được điền từ manual chính thức Autoflame DTI80100.
> Không sử dụng bảng register "phổ biến" từ nguồn không chính thức.

## Cách tra cứu

1. Tải manual: Autoflame DTI80100 Technical Manual (liên hệ Autoflame hoặc đại lý)
2. Tìm mục "Modbus Register Map" hoặc "Communication Protocol"
3. Xác nhận:
   - Slave ID mặc định
   - Function code được hỗ trợ (0x03 / 0x04)
   - Địa chỉ register (4xxxx hay 0-based?)
   - Scale / đơn vị từng trường
   - Dữ liệu Universal I/O Module có nằm chung register map không

## Thông tin kết nối (cần xác nhận)

| Tham số     | Giá trị dự kiến | Trạng thái   |
|-------------|-----------------|--------------|
| IP          | 192.168.x.80    | Cần kiểm tra |
| Port        | 502             | Cần kiểm tra |
| Slave ID    | 1               | Cần kiểm tra |
| Byte order  | Big-endian      | Cần kiểm tra |

## Register Map (điền sau khi có manual)

| Địa chỉ | Tên field   | Đơn vị | Scale | Kiểu dữ liệu | Ghi chú |
|---------|-------------|--------|-------|--------------|---------|
| TBD     | O2          | %      | TBD   | INT16/UINT16 |         |
| TBD     | CO          | ppm    | TBD   | INT16/UINT16 |         |
| TBD     | CO2         | %      | TBD   | INT16/UINT16 |         |
| TBD     | NOx         | ppm    | TBD   | INT16/UINT16 |         |
| TBD     | Flue Temp   | °C     | TBD   | INT16/UINT16 |         |
| TBD     | Fuel Flow   | TBD    | TBD   | INT16/UINT16 | Từ I/O Module |

## Sau khi có manual

1. Cập nhật bảng trên
2. Cập nhật `router-script/config.example.json` → trường `registers`
3. Cập nhật `data-model.md` trong `.kiro/steering/`
4. Test với mock response trước khi kết nối DTI thật
