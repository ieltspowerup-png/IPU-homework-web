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

- T6 (`server/sql/changes.sql`, `server/src/changes.mjs`, `GET /api/changes`); test `server.test.mjs` 31/31,
  `rls.test.mjs` 29/29. Đã có agent kiểm định soát (xem dưới); CHƯA chạy trên PostgreSQL thật.
  - Chọn: web hỏi định kỳ một số phiên bản (không WebSocket/SSE, không giữ kết nối, không thêm gói npm).
    Ước lượng (chưa đo) mỗi lần hỏi dưới 1 KB.
  - Trigger trong database tăng số lúc COMMIT, nên cả sửa thẳng trong database cũng báo. Không có nội dung dòng nào đi ra.
  - Nhân sự có chung một số. Học viên chỉ thấy đổi khi phần chung hoặc phần của chính mình đổi.
  - Không báo: tự lưu nháp bài của HV, nháp và mẫu nhận xét của GV, sổ đếm đăng nhập.

- 2027-01-02, soát T6–T9 bằng agent kiểm định (trước đó chưa ai soát), đã sửa (commit 2dc78f2, 7af279e, và một commit soát lại sau đó):
  - Chạy lại khôi phục khi đang dở không còn chụp database dở thành "bản sao" hay bật web giữa chừng.
  - Chuyển dữ liệu: chạy lại không còn báo "đã khớp" khi nguồn đã đổi, hoặc bảng có dữ liệu không được chép.
  - Dockerfile đặt sẵn `FILES_DIR=/app/store/files`.
  - Migration không còn giữ khoá dòng đếm làm lệnh ghi của người dùng phải chờ.
  - IPU 64: học viên không đọc được ghi chú bàn giao về bạn cùng lớp.
  - Máy chủ riêng: hết phiên giữa chừng thì hiện cảnh báo đỏ (không tự tải lại); đăng nhập số điện thoại báo lỗi đúng.
  - Chưa thử được: `pg_dump`/`pg_restore` thật, dựng image Docker, cảnh báo hết phiên trên trình duyệt thật.

## Đang làm
- T1–T9 xong, đã gộp về `feat/may-chu-rieng`. Test `tests/db/*.test.mjs` 105/105, `tests/*.test.mjs` 110/110.
  Đã chạy thử tại máy (PGlite, dữ liệu giả, `node tests/db/chay-thu.mjs`): 5 vai trò đăng nhập được, HV đăng nhập
  bằng số điện thoại và nộp bài, GV thấy bài. CHƯA chạy trên PostgreSQL thật sau T5, chưa dựng image Docker.
- Còn T10: chạy thử trên Vibe Host (chờ Thầy đồng ý).
- Khách chưa đăng nhập không gọi được hàm nào; phiên đang dùng tự gia hạn.

## Cần nhớ
- 2027-01-02: đã sửa nút hai mũi tên và đầu trang học viên bị cắt; cập nhật CLAUDE.md theo máy chủ riêng; thêm
  `.github/workflows/may-chu.yml` (CHƯA chạy lần nào, cần push; có dựng image và thử sao lưu/khôi phục thật).
  Bản thử trên Vibe Host chưa có các sửa này.
- 2027-01-02 T10: ĐÃ đưa bản thử lên https://ipu-kiem-tra.n5.tinhgon.xyz (app "IPU kiem tra", mã ce74556, đặt trong
  `tools/vibehost-check/` của nhánh `thu/vibehost-check`). Trang mở được, khách bị chặn. Chưa có tài khoản: chờ Thầy đặt
  `ADMIN_EMAIL`, `ADMIN_PASSWORD` rồi deploy lại; sau đó thử 4 vai trò và tải tệp + deploy lại xem tệp còn không.
- 2027-01-02 Thầy chốt: BỎ HẲN "Tài liệu của tôi" của GV, kể cả folder chia sẻ cho lớp (HV cũng không còn thấy). Không viết thêm gì cho nó.
- 2027-01-02: đã gỡ trên web thật (PR #32 đã merge). Nhập `origin/main` vào nhánh này trước khi làm T7.
  Không tự xoá bảng hay tệp đã có; muốn xoá dữ liệu phải hỏi Thầy. T9 hỏi Thầy có chuyển tệp cũ sang không.
- 2027-01-02: đã chạy trên PostgreSQL 16 thật (app thử Vibe Host): dựng database, đăng nhập, đọc ghi, hàm, phân quyền đều đạt.
  App thử dựng từ nhánh `thu/vibehost-check` (chép `server/` + migration vào `tools/vibehost-check/`, chạy `selftest.mjs`,
  kết quả trong nhật ký chạy, dòng `[TUKIEM]`). Muốn thử lại phải chép lại mã mới; deploy cần Thầy đồng ý.
- T7: máy chủ chưa trả CORS; web và API khác địa chỉ thì phải thêm. Đăng nhập bằng số điện thoại trả
  `refresh_token` trùng `access_token`; muốn "ghi nhớ đăng nhập" thì gửi thêm `remember: true`.
- T7: gateway mới đọc một lần (server trả hết, có `limit`/`offset`), ném lỗi khi điều kiện là `undefined`.
- T7, cập nhật tức thời. Gọi `GET <API>/api/changes`, header `Authorization: Bearer <mã phiên>`; trả `{ "version": "…" }`
  (chuỗi, chỉ so sánh bằng/khác). 401 = hết phiên, ngừng hỏi; 403 = tài khoản không có vai trò. Không đăng nhập thì không hỏi.
  1. `watchChanges(channelName, onChange)`: hỏi mỗi 30 giây, CHỈ khi tab đang hiện, và hỏi ngay khi tab hiện lại.
     Lần đầu chỉ ghi nhớ; số khác thì gọi `onChange({})` (`isDraftAutosaveEvent`, `isOwnRecentWrite` đều trả false).
     Trả về hàm huỷ (dừng hẹn giờ). Lỗi mạng thì bỏ qua lần đó.
  2. Thêm `db.syncChanges?.()` (đọc số và ghi nhớ, không gọi `onChange`), gọi trong `getDomainSnapshot` TRƯỚC khi đọc
     dữ liệu. Không có bước này thì mỗi lần mình tự ghi sẽ bị tải lại toàn bộ thêm một lần. Bản Supabase không có
     hàm này. Không ghi nhớ lại sau mỗi lệnh ghi trong gateway: tự lưu nháp không tải lại, sẽ nuốt mất thay đổi của người khác.
  3. Khi dùng máy chủ riêng, TẮT hai lối tải lại toàn bộ dự phòng trong `startup.js` (hẹn giờ 120 giây và lúc tab hiện
     lại, `refreshFromPoll`): số phiên bản đã thay chúng, để lại là tốn băng thông.
- `bootstrap.sql` cần `DATABASE_URL` là superuser (Vibe Host: đúng; VPS tự cài: đúng; database thuê ngoài có thể không).
- T7: gửi tệp bằng thân yêu cầu thô kèm Content-Type (supabase-js gửi multipart, máy chủ này không nhận kiểu đó).
- T8/T10: chưa giới hạn tổng dung lượng mỗi người; theo dõi đĩa.
- T9: chép tệp vào `FILES_DIR/<bucket>/<uuid>` và ghi `metadata.blob`; tệp mồ côi khi xoá học viên cần dọn.
- T9: đếm số mật khẩu không bắt đầu bằng `$2a$` trước khi chuyển.
- Khi có nhiều người dùng: mọi thay đổi làm các tab nhân sự tải lại toàn bộ; đo băng thông, cân nhắc chia số theo lớp.
- CLAUDE.md chưa ghi về `ipu-gateway.js` (file này cũng giữ một `?v=` của `data-gateway.js`).

## Chờ Thầy
- 2027-01-02 **Bỏ Supabase**: không sửa gì cho Supabase nữa, web cũ đang ngưng. PR 30 để nguyên. Các mục Supabase
  bên dưới chỉ còn để tham khảo.
- T10: đồng ý đưa bản mới lên Vibe Host chạy thử? (cần PostgreSQL 16, thư mục lưu bền `/app/store`,
  `DATABASE_URL`, `TRUST_PROXY=1`, `ADMIN_EMAIL`/`ADMIN_PASSWORD` do Thầy tự điền). Sau deploy: tải 1 tệp,
  deploy lại, xem tệp còn không.
- Có chuyển dữ liệu cũ sang không? Nếu có: Vibe Host có cửa chạy lệnh trong máy chủ không (hỏi Mắt Bão).
- Hỏi Mắt Bão: có sao lưu cả database và `/app/store` không (`backup.sh` chỉ dùng cho VPS).
- 2027-01-02: lỗ hổng Tư vấn viên chiếm tài khoản qua `students.account_id`: mã sửa đã merge (PR #31, IPU 63). Đã chạy trên
  Supabase hay chưa thì sổ này không biết; máy chủ mới đã chặn.
