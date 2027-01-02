# IPU web — ghi chú cho Claude

Đọc `docs/SPEC.md` trước khi làm tính năng: spec nghiệp vụ, 4 role, quyết định đã chốt.

## Không còn dùng Supabase (Thầy chốt 2027-01-02)

Web cũ đã ngưng. **Không sửa gì cho Supabase**: không migration, SQL, Edge Function hay hướng dẫn deploy cho Supabase.
Web chạy trên **máy chủ riêng** (`server/`: Node 22 + PostgreSQL 16), đóng gói bằng `Dockerfile` ở gốc, chạy được trên
Vibe Host hoặc VPS bất kỳ. Làm việc trên nhánh máy chủ (`feat/may-chu-rieng`) hoặc nhánh tách từ nó, **không** từ `main`.
Hướng dẫn cài, sao lưu: `server/README.md`. Tiến độ và việc chờ Thầy: `docs/tien-do-may-chu-rieng.md`.
(`README.md` ở gốc và phần Supabase trong mã còn là của bản cũ.)

## Code thật nằm ở đâu

- App chạy thật: `public/app/` (JavaScript thuần, không framework, không bundler).
  - `src/prototype.js`: gần như toàn bộ giao diện và logic (rất lớn; sửa có chủ đích, đọc kỹ vùng xung quanh).
  - `src/supabase-auth.js`: đăng nhập, đọc/ghi dữ liệu (các hàm `authBridge.*` mà giao diện gọi). Tên cũ, dùng cho cả
    máy chủ riêng. Chỉ gọi dữ liệu qua `db.…`.
  - `src/ipu-gateway.js`: cửa nói chuyện với máy chủ riêng (dùng khi `auth-config.json` có `"backend": "ipu"`, máy chủ
    tự trả tệp này). Cùng giao diện với `data-gateway.js`; thêm phương thức thì thêm ở đây và test trong
    `tests/db/gateway.test.mjs`. `?v=` của nó nằm trong `supabase-auth.js`.
  - `src/data-gateway.js`: cửa của bản Supabase cũ, còn lại một số phần dùng chung. Nơi duy nhất dùng thư viện Supabase.
    Số `?v=` của nó nằm ở các dòng import đầu `supabase-auth.js` và `ipu-gateway.js`. Đổi phương thức trong cầu nối thì
    cập nhật `tests/supabase-calls.test.mjs` (chốt lại bằng `UPDATE_CALLS=1`, và đọc kỹ vì sao khác).
  - `src/submission-status.js`: **nguồn duy nhất** cho quy tắc trạng thái bài (đã nộp/trễ/thiếu/không áp dụng, nhóm chọn 1). Hàm thuần, có test. Không viết lại các quy tắc này trong prototype.js.
  - `src/advisor-crm.js`: phần riêng của Tư vấn viên: trang chủ, lịch nghỉ, CRM (danh sách, nhập Excel, nhắc phí, KPI,
    ghi chú/việc cần làm, đăng nhập HV), tạo lớp và danh sách lớp. `advisorDashboard`/`advisorCalendar` trong prototype.js
    chỉ còn là hàm một dòng chuyển tiếp sang file này.
    Tách khỏi prototype.js để HV/GV không phải tải; `startup.js` chỉ `import()` khi tài khoản có vai trò `advisor`
    hoặc chạy demo. Code trong đó dùng biến chung qua `app.<tên>` (getter trong `sharedScope` của prototype.js) và
    chạy đúng chỗ cũ qua `advisorModule?.install…(sharedScope)`. Dùng biến chung mới thì thêm getter vào `sharedScope`
    (test `role-modules-split.test.mjs` sẽ báo nếu quên).
  - `src/academic.js`: phần riêng của Team học thuật, tách và tải theo đúng cách trên (`academicModule`, vai trò `academic`):
    danh sách và trình soạn giáo án, version giáo án, áp dụng giáo án cho lớp, xem trước, Excel giáo án, tài liệu, thống kê.
    Form tạo/sửa bài (`taskBuilderModal`) dùng chung với Giáo viên nên vẫn ở prototype.js.
  - `src/teacher.js`: phần riêng của Giáo viên, tách và tải theo đúng cách trên (`teacherModule`, vai trò `teacher`): trang chủ GV,
    màn hình Chấm bài, trình chấm (toolbar, comment, lưu nháp, xuất bản), Học viên, Nghỉ phép.
    Các lớp bọc `marking`/`speakingMarking` đều nằm ở đây. Vẫn ở prototype.js vì vai trò khác cũng dùng: `needsTeacherMarking`,
    `markingStatusFor`, màn hình HV xem feedback, bấm comment tìm đoạn đánh dấu, tiến độ lớp.
  - Thêm màn hình mới vào một file vai trò thì thêm route vào `roleModuleRoutes` trong prototype.js, để tài khoản không tải
    file đó được đưa về trang chủ thay vì lỗi.
  - `src/google-docs-access.js`: kiểm tra link Google Docs đã mở quyền trước khi HV nộp (gọi chức năng `ipu-docs-access`; lỗi thì vẫn cho nộp).
  - `src/startup.js`: khởi động, tự `import()` prototype.js, supabase-auth.js, certificate.js.
  - `src/ipu-logo.js`: logo SVG nhúng; `prototype.js` import (số `?v=` nằm ở dòng import đầu file).
- Máy chủ: `server/src/`: `app.mjs` (cổng HTTP), `auth.mjs` (đăng nhập, phiên), `data.mjs` (`/api/data`), `files.mjs`
  (kho tệp trên đĩa), `functions.mjs` (3 chức năng thay Edge Function), `changes.mjs` (báo có thay đổi, web hỏi định kỳ),
  `static.mjs` (phục vụ `public/app`), `migrate.mjs`. `server/sql/`: lớp giả lập `auth`/`storage` và quyền.
  `server/tools/`: chuyển dữ liệu cũ (chưa quyết có chuyển không).
- Database: `supabase/migrations/` vẫn là nơi chứa migration (Postgres + RLS); máy chủ tự chạy file mới khi khởi động.
  `supabase/functions/` là bản cũ, chỉ để đối chiếu.
- Deploy: dựng `Dockerfile` (có nén JS/CSS bằng `tools/build/minify.mjs`). Bản thử trên Vibe Host dựng từ nhánh
  `thu/vibehost-check`, thư mục `tools/vibehost-check/` (chép mã vào đó rồi deploy lại; hỏi Thầy trước).
  Chưa có bản chạy thật.

## Quy ước bắt buộc

- **Cache-busting thủ công.** Sửa một file JS thì tăng số `?v=` ở nơi import nó:
  `startup.js` giữ `?v=` của `prototype.js`, `supabase-auth.js`, `certificate.js`, `advisor-crm.js`, `academic.js`, `teacher.js`;
  vì `startup.js` vừa đổi nên tăng luôn `?v=` của `startup.js` trong `index.html`.
  Sửa CSS thì tăng `?v=` của `app.bundle.css` trong `index.html`.
- **CSS:** sửa file CSS nguồn, rồi chạy `sh public/app/build-css.sh` để tạo lại `app.bundle.css`.
  Thứ tự nằm trong `css-order.txt`. CI sẽ báo lỗi nếu bundle không khớp nguồn.
- **Migration:** file mới `supabase/migrations/YYYYMMDD_NNN_ten.sql`, số NNN tiếp theo (hiện tới 064).
  Đầu file ghi mục đích. Không sửa migration đã chạy. Máy chủ tự chạy khi khởi động, nên lỗi trong file làm web không
  lên được: phải có test. Không còn cần script rollback hay `QUERY_INDEX.md`.
- **Quyền:** quyền dữ liệu vẫn do RLS quyết định. Khách chưa đăng nhập không gọi được hàm nào. Không bao giờ commit `.env*`.
- **Băng thông:** chỉ đọc phần cần; tránh tải lại toàn bộ dữ liệu khi không cần.
- Quy trình: mỗi thay đổi làm trên nhánh riêng, chủ dự án ("Thầy") duyệt rồi mới merge.
- Giao diện và thông báo cho người dùng viết bằng tiếng Việt.

## Kiểm tra

- Node.js 22: `~/.local/node-v22.24.0-darwin-arm64/bin` (đã có trong `~/.zprofile`; shell không phải login thì thêm vào PATH).
- Test JS: `node --test tests/<file>.mjs` (không cần cài gói). GitHub chạy theo `.github/workflows/may-chu.yml` (test, dựng image,
  chạy với PostgreSQL 16, sao lưu và khôi phục).
  `rendered-html.test.mjs` đọc thẳng mã nguồn (qua `tests/app-source.mjs`, gộp prototype.js và teacher.js).
- **Test database và máy chủ:** `npm ci --prefix tests/db` rồi `node --test tests/db/*.test.mjs` (PGlite, Postgres trong
  Node). Thêm migration hoặc sửa máy chủ thì thêm test ở đây.
- **Chạy thử tại máy:** `node tests/db/chay-thu.mjs`, mở `http://127.0.0.1:4599` (dữ liệu giả; tài khoản ghi ở đầu file).
- `node --check public/app/src/<file>.js` để kiểm cú pháp.
- **So ảnh màn hình** (khi dọn CSS hoặc sửa code mà giao diện không được đổi): `node tools/visual/snapshot.mjs <trước>` trên
  `main`, sửa xong chụp `<sau>`, rồi `node tools/visual/compare.mjs <trước> <sau>`. Chụp bản demo bằng Chrome có sẵn,
  không cần cài gói. Không phủ hộp thoại, hover, focus và dữ liệu thật.
