---
name: ipu-ui-lab
description: Dùng khi Thầy cần chọn thiết kế giao diện cho web IPU (màn hình mới, đổi bố cục, icon, thẻ, nút). Dựng "lab" 4 phương án cho mỗi chi tiết, đúng theme hiện tại.
---

# Lab thiết kế cho web IPU

Thầy thích chọn từ các phương án cụ thể hơn là mô tả chung. Mỗi lần có quyết định thiết kế, dựng một lab.

## Quy tắc của lab

- **4 phương án cho mỗi chi tiết** (kể cả khi Thầy hỏi tiếp chi tiết nhỏ hơn). Đánh nhãn A, B, C, D.
- Tất cả phương án phải nằm trong phong cách hiện tại: kem ấm, chữ tiêu đề Merriweather, "Sổ tay giấy", icon silhouette nét 2 px (Bộ 1). Mỗi vai trò có màu nhấn riêng nhưng nút, bố cục, font dùng chung.
- **Không emoji.** Dùng icon silhouette tối giản.
- Dùng dữ liệu mẫu giống thật (tên lớp, buổi, task của IPU) để Thầy hình dung.
- Mỗi chi tiết một khối riêng, có tiêu đề ngắn; không trộn nhiều quyết định vào một khối.
- Thiết kế cho laptop trước (HV dùng laptop là chính); nếu liên quan, thêm khung điện thoại.
- Trạng thái không chỉ dùng màu: dùng hình dạng khác nhau kèm chữ.

## Vòng tự kiểm tra bằng hình ảnh

Trước khi đưa lab cho Thầy:
1. Mở trang lab bằng trình duyệt, chụp ảnh màn hình ở kích thước laptop.
2. Tự xem: chữ có dễ đọc không, khoảng cách có đều không, các phương án có thật sự khác nhau không, có chỗ nào lệch so với theme không.
3. Sửa và chụp lại. Tối đa 3 vòng.

## Sau khi Thầy chọn

1. Ghi lựa chọn vào `CLAUDE.md` (mục Giao diện) hoặc một file thiết kế để lần sau không hỏi lại.
2. Cài đặt vào `public/app/` đúng theme chung, không tạo kiểu riêng lẻ cho từng màn hình.
3. Nếu sửa CSS trong `css-order.txt`, chạy `sh public/app/build-css.sh`.
4. Hỏi Thầy trước khi bỏ mục nào đang có trên giao diện (Thầy muốn được báo rõ phần nào bị bỏ).
