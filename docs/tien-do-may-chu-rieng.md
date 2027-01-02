# Sổ tiến độ: máy chủ riêng

Thư mục làm việc: `/Users/damdutri/Desktop/Web IPU/.claude/worktrees/cach-b`, nhánh `feat/may-chu-rieng`.
Kế hoạch: `docs/superpowers/plans/2027-01-02-may-chu-rieng.md`.

KHOA: (trống)
<!-- Phiên đang làm ghi "KHOA: <giờ ISO>" và làm mới sau mỗi bước; xong lượt thì đặt lại "(trống)".
     Phiên khác thấy giờ mới hơn 90 phút thì không làm. -->

## Đã xong
- T1, T2. Agent kiểm định tìm 8 lỗi, đã sửa cả 8; `tests/db/server.test.mjs` 14/14, `rls.test.mjs` 29/29.
- T3 (`server/src/data.mjs`, `POST /api/data`). Agent kiểm định tìm 6 điểm ổn định, đã sửa cả 6; test 20/20 và 29/29.

- T4 (`server/src/files.mjs`, địa chỉ `/storage/v1/object/...`). Agent kiểm định tìm 6 lỗi, đã sửa; test 24/24. Thêm migration 061, 062
  (sửa luật quyền có sẵn, CHƯA chạy trên Supabase). Bản trên app thử Vibe Host chưa có kho tệp.
- T5 (`server/src/functions.mjs`, địa chỉ `/functions/v1/<tên>` như cũ). Agent kiểm định thấy 4 lỗi nhỏ, đã sửa cả 4;
  test `server.test.mjs` 29/29, `rls.test.mjs` 29/29.
  - Quyết định: không cấp `service_role` cho máy chủ; chỉ cấp thêm vài quyền hẹp cho `ipu_auth` (`grants.sql`).
  - Quyết định: đếm đăng nhập sai trong bộ nhớ máy chủ, không dùng bảng `student_login_attempts`.
  - Khác bản cũ: hồ sơ học viên gắn với tài khoản nhân sự thì từ chối (409).

## Đang làm
- Tiếp theo: T6 (cập nhật tức thời).

## Cần nhớ
- 2027-01-02 Thầy chốt: BỎ HẲN "Tài liệu của tôi" của GV, kể cả folder chia sẻ cho lớp (HV cũng không còn thấy). Không viết thêm gì cho nó.
  Không tự xoá bảng hay tệp đã có; muốn xoá dữ liệu phải hỏi Thầy. T9 hỏi Thầy có chuyển tệp cũ sang không.
- 2027-01-02: đã chạy trên PostgreSQL 16 thật (app thử Vibe Host): dựng database, đăng nhập, đọc ghi, hàm, phân quyền đều đạt.
  App thử dựng từ nhánh `thu/vibehost-check` (chép `server/` + migration vào `tools/vibehost-check/`, chạy `selftest.mjs`,
  kết quả trong nhật ký chạy, dòng `[TUKIEM]`). Muốn thử lại phải chép lại mã mới; deploy cần Thầy đồng ý.
- T7: máy chủ chưa trả CORS; web và API khác địa chỉ thì phải thêm. Đăng nhập bằng số điện thoại trả
  `refresh_token` trùng `access_token`; muốn "ghi nhớ đăng nhập" thì gửi thêm `remember: true`.
- T7: gateway mới đọc một lần (server trả hết, có `limit`/`offset`), ném lỗi khi điều kiện là `undefined`.
- `bootstrap.sql` cần `DATABASE_URL` là superuser (Vibe Host: đúng; VPS tự cài: đúng; database thuê ngoài có thể không).
- T7: gửi tệp bằng thân yêu cầu thô kèm Content-Type (supabase-js gửi multipart, máy chủ này không nhận kiểu đó).
- T8/T10: chưa giới hạn tổng dung lượng mỗi người; theo dõi đĩa.
- T9: chép tệp vào `FILES_DIR/<bucket>/<uuid>` và ghi `metadata.blob`; tệp mồ côi khi xoá học viên cần dọn.
- T9: đếm số mật khẩu không bắt đầu bằng `$2a$` trước khi chuyển.
- CI (`.github/workflows/pages.yml`) chưa chạy `server.test.mjs`.

## Chờ Thầy
- 2027-01-02: **LỖ HỔNG trên web thật (Supabase), chưa sửa.** Tài khoản Tư vấn viên sửa được cột `students.account_id`
  (đã thử trên database giả dựng từ migration), rồi chức năng `ipu-student-login` không kiểm tài khoản đó là của ai
  (đọc mã, chưa thử trên web thật). Ghép lại: Tư vấn viên có thể đặt lại mật khẩu và chiếm tài khoản Tổng tài.
  Cần Thầy đồng ý sửa (nhánh riêng, rồi Thầy deploy Edge Function). Máy chủ mới đã chặn.
- Thời điểm gỡ "Tài liệu của tôi" khỏi web: chỉ ở bản mới (T7) hay gỡ trên web đang chạy luôn. Chưa trả lời thì chưa sửa giao diện.
