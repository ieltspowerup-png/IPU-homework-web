# Sổ tiến độ: máy chủ riêng

Thư mục làm việc: `/Users/damdutri/Desktop/Web IPU/.claude/worktrees/cach-b`, nhánh `feat/may-chu-rieng`.
Kế hoạch: `docs/superpowers/plans/2027-01-02-may-chu-rieng.md`.

KHOA: (trống)
<!-- Phiên đang làm ghi "KHOA: <giờ ISO>" và làm mới sau mỗi bước; xong lượt thì đặt lại "(trống)".
     Phiên khác thấy giờ mới hơn 90 phút thì không làm. -->

## Đã xong
- T1, T2. Agent kiểm định tìm 8 lỗi, đã sửa cả 8; `tests/db/server.test.mjs` 14/14, `rls.test.mjs` 29/29.

## Đang làm
- Tiếp theo: T3 (đọc/ghi dữ liệu và RPC). Agent kiểm định soát T3 kèm các chỗ vừa sửa.

## Cần nhớ
- Mới test trên PGlite, CHƯA chạy trên PostgreSQL thật. Cần thử `server/src/index.mjs` trên PostgreSQL 16 trước khi tin
  (role `ipu_owner`, đăng nhập bằng `authenticator`/`ipu_auth`, khoá advisory).
- T5 cần quyền kiểu `service_role` cho các chức năng máy chủ: `authenticator` hiện không được cấp role đó.
- T9: đếm số mật khẩu không bắt đầu bằng `$2a$` trước khi chuyển.
- CI (`.github/workflows/pages.yml`) chưa chạy `server.test.mjs`.

## Chờ Thầy
- (không)
