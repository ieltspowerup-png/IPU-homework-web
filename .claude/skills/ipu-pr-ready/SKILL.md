---
name: ipu-pr-ready
description: Dùng khi một thay đổi cho web IPU đã xong và sắp xin Thầy duyệt. Kiểm tra diff, chạy lint/test, dựng CSS, viết mô tả PR 4 mục. Không merge, không đẩy lên main.
---

# Chuẩn bị PR cho Thầy duyệt

Merge vào `main` là deploy thật cho HV (GitHub Pages). Vì vậy luôn làm trên nhánh và để Thầy quyết định merge.

## Danh sách kiểm tra

1. `git status` và đọc **toàn bộ** diff. Không có file `.env*`, khoá bí mật, thư mục build, hay thay đổi ngoài ý định.
2. Nếu sửa file CSS trong `public/app/css-order.txt`: chạy `sh public/app/build-css.sh` và đảm bảo `app.bundle.css` đã được cập nhật trong diff.
3. Chạy `pnpm lint` và `pnpm test` khi thay đổi chạm code có test (`tests/`). Ghi kết quả thật; nếu không chạy được, nói lý do, không nói là đã qua.
4. Nếu có truy vấn dữ liệu thay đổi: chạy kỹ năng `ipu-egress-check`.
5. Nếu có thay đổi database: đã có migration kèm verify và rollback, và dòng trong `supabase/QUERY_INDEX.md`.
6. Giao diện: không emoji, dùng đúng theme chung, đã tự chụp ảnh màn hình kiểm tra.
7. Cập nhật `HANDOFF.md` (việc đã xong, việc còn lại).

## Mô tả PR (tiếng Việt, 4 mục)

- **Đổi gì:** vài câu dễ hiểu cho người không làm kỹ thuật.
- **Ảnh hưởng egress/hiệu năng:** có hay không, ước lượng nếu có.
- **Migration:** file nào cần chạy, thứ tự, cách `verify`.
- **Cách kiểm tra:** các bước Thầy bấm thử trên web.

## Không làm

- Không merge, không push lên `main`, không chạy SQL lên Supabase thật.
