# Sổ tiến độ: máy chủ riêng

Thư mục làm việc: `/Users/damdutri/Desktop/Web IPU/.claude/worktrees/cach-b`, nhánh `feat/may-chu-rieng`.
Kế hoạch: `docs/superpowers/plans/2027-01-02-may-chu-rieng.md`.

KHOA: 2027-01-02T16:23+07:00
<!-- Phiên đang làm ghi "KHOA: <giờ ISO>" và làm mới sau mỗi bước; xong lượt thì đặt lại "(trống)".
     Phiên khác thấy giờ mới hơn 90 phút thì không làm. -->

## Đã xong
- T1, T2. Agent kiểm định tìm 8 lỗi, đã sửa cả 8; `tests/db/server.test.mjs` 14/14, `rls.test.mjs` 29/29.
- T3 (`server/src/data.mjs`, `POST /api/data`). Agent kiểm định tìm 6 điểm ổn định, đã sửa cả 6; test 20/20 và 29/29.

- T4 (`server/src/files.mjs`, địa chỉ `/storage/v1/object/...`). Agent kiểm định tìm 6 lỗi, đã sửa; test 24/24. Thêm migration 061, 062
  (sửa luật quyền có sẵn, CHƯA chạy trên Supabase). Bản trên app thử Vibe Host chưa có kho tệp.

## Đang làm
- Tiếp theo: T5 (3 chức năng máy chủ).

## Cần nhớ
- 2027-01-02 Thầy chốt: BỎ HẲN "Tài liệu của tôi" của GV, kể cả folder chia sẻ cho lớp (HV cũng không còn thấy). Không viết thêm gì cho nó.
  Không tự xoá bảng hay tệp đã có; muốn xoá dữ liệu phải hỏi Thầy. T9 hỏi Thầy có chuyển tệp cũ sang không.
- 2027-01-02: đã chạy trên PostgreSQL 16 thật (app thử Vibe Host): dựng database, đăng nhập, đọc ghi, hàm, phân quyền đều đạt.
  App thử dựng từ nhánh `thu/vibehost-check` (chép `server/` + migration vào `tools/vibehost-check/`, chạy `selftest.mjs`,
  kết quả trong nhật ký chạy, dòng `[TUKIEM]`). Muốn thử lại phải chép lại mã mới; deploy cần Thầy đồng ý.
- T5 cần quyền kiểu `service_role` cho các chức năng máy chủ: `authenticator` hiện không được cấp role đó.
- T7: gateway mới đọc một lần (server trả hết, có `limit`/`offset`), ném lỗi khi điều kiện là `undefined`.
- `bootstrap.sql` cần `DATABASE_URL` là superuser (Vibe Host: đúng; VPS tự cài: đúng; database thuê ngoài có thể không).
- T7: gửi tệp bằng thân yêu cầu thô kèm Content-Type (supabase-js gửi multipart, máy chủ này không nhận kiểu đó).
- T8/T10: chưa giới hạn tổng dung lượng mỗi người; theo dõi đĩa.
- T9: chép tệp vào `FILES_DIR/<bucket>/<uuid>` và ghi `metadata.blob`; tệp mồ côi khi xoá học viên cần dọn.
- T9: đếm số mật khẩu không bắt đầu bằng `$2a$` trước khi chuyển.
- CI (`.github/workflows/pages.yml`) chưa chạy `server.test.mjs`.

## Chờ Thầy
- Thời điểm gỡ "Tài liệu của tôi" khỏi web: chỉ ở bản mới (T7) hay gỡ trên web đang chạy luôn. Chưa trả lời thì chưa sửa giao diện.
