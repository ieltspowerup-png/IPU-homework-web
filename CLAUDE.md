# IPU web — ghi chú cho Claude

Đọc `docs/SPEC.md` trước khi làm tính năng: spec nghiệp vụ, 4 role, quyết định đã chốt.
`README.md` có hướng dẫn deploy và cấu hình Supabase.

## Code thật nằm ở đâu

- App chạy thật: `public/app/` (JavaScript thuần, không framework, không bundler).
  - `src/prototype.js`: gần như toàn bộ giao diện và logic (rất lớn; sửa có chủ đích, đọc kỹ vùng xung quanh).
  - `src/supabase-auth.js`: đăng nhập, đọc/ghi dữ liệu (các hàm `authBridge.*` mà giao diện gọi).
  - `src/data-gateway.js`: **nơi duy nhất** dùng thư viện Supabase (đọc, ghi, RPC, kho tệp, realtime, đăng nhập, Edge
    Function). `supabase-auth.js` chỉ gọi qua `db.…`; đổi nhà cung cấp thì viết lại file này. Số `?v=` của nó nằm ở hai
    dòng import đầu `supabase-auth.js`. Thêm hoặc đổi phương thức trong cầu nối thì cập nhật `tests/supabase-calls.test.mjs`
    (chốt lại bằng `UPDATE_CALLS=1`, và đọc kỹ vì sao khác).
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
    màn hình Chấm bài, trình chấm (toolbar, comment, lưu nháp, xuất bản), mẫu phản hồi, Tài liệu của tôi, Học viên, Nghỉ phép.
    Các lớp bọc `marking`/`speakingMarking` đều nằm ở đây. Vẫn ở prototype.js vì vai trò khác cũng dùng: `needsTeacherMarking`,
    `markingStatusFor`, màn hình HV xem feedback, bấm comment tìm đoạn đánh dấu, folder tài nguyên lớp, tiến độ lớp.
  - Thêm màn hình mới vào một file vai trò thì thêm route vào `roleModuleRoutes` trong prototype.js, để tài khoản không tải
    file đó được đưa về trang chủ thay vì lỗi.
  - `src/google-docs-access.js`: kiểm tra link Google Docs đã mở quyền trước khi HV nộp (gọi Edge Function `ipu-docs-access`; lỗi thì vẫn cho nộp).
  - `src/startup.js`: khởi động, tự `import()` prototype.js, supabase-auth.js, certificate.js.
  - `src/ipu-logo.js`: logo SVG nhúng; `prototype.js` import (số `?v=` nằm ở dòng import đầu file).
- Không còn vỏ hosting Vinext/ChatGPT Sites trên `main`. Địa chỉ cũ `…chatgpt.site` vẫn chạy bản cũ (không cập nhật);
  muốn bỏ thì deploy nhánh `sites/chuyen-huong-sang-github-pages` lên Sites (xem README).
- Database: `supabase/migrations/` (Postgres + RLS). Edge Function: `supabase/functions/`.
- Deploy: push lên `main` → `.github/workflows/pages.yml` kiểm tra rồi đưa `public/app` lên GitHub Pages.
  Bản deploy được nén JS/CSS bằng `tools/build/minify.mjs` (esbuild, từng file, không gộp); repo giữ mã đọc được.
  Lỗi chỉ thấy trên web thật mà không thấy khi chạy `public/app` trên máy → nghĩ tới bước nén.
  `main` là production; không có staging.

## Quy ước bắt buộc

- **Cache-busting thủ công.** Sửa một file JS thì tăng số `?v=` ở nơi import nó:
  `startup.js` giữ `?v=` của `prototype.js`, `supabase-auth.js`, `certificate.js`, `advisor-crm.js`, `academic.js`, `teacher.js`;
  vì `startup.js` vừa đổi nên tăng luôn `?v=` của `startup.js` trong `index.html`.
  Sửa CSS thì tăng `?v=` của `app.bundle.css` trong `index.html`.
- **CSS:** sửa file CSS nguồn, rồi chạy `sh public/app/build-css.sh` để tạo lại `app.bundle.css`.
  Thứ tự nằm trong `css-order.txt`. CI sẽ báo lỗi nếu bundle không khớp nguồn.
- **Migration:** file mới `supabase/migrations/YYYYMMDD_NNN_ten.sql`, số NNN tiếp theo (hiện tới 060; 058 nằm ở PR #11).
  Đầu file có khối chú thích `QUERY TITLE / PURPOSE / RUN / ROLLBACK` như các file gần đây.
  Kèm script rollback trong `supabase/scripts/` và thêm dòng vào `supabase/QUERY_INDEX.md`.
  Không sửa migration cũ. Không tự chạy migration lên Supabase; chủ dự án chạy tay trong SQL Editor.
- **Quyền:** mọi quyền dữ liệu do RLS quyết định, khóa publishable nằm trong trình duyệt.
  Không bao giờ đưa service-role key vào code frontend hay commit `.env*`.
- **Egress:** Supabase từng khóa truy cập vì quá egress. Tránh tải lại toàn bộ dữ liệu;
  chỉ đọc phần cần, dùng phân trang (`readRowsIncrementally`), giữ cache trên thiết bị.
- Quy trình: mỗi thay đổi làm trên nhánh riêng, chủ dự án ("Thầy") duyệt rồi mới merge vào `main`.
- Giao diện và thông báo cho người dùng viết bằng tiếng Việt.

## Kiểm tra

- Node.js 22: `~/.local/node-v22.24.0-darwin-arm64/bin` (đã có trong `~/.zprofile`; shell không phải login thì thêm vào PATH).
- Test JS: `node --test tests/<file>.mjs` (không cần cài gói). Danh sách CI chạy nằm trong `.github/workflows/pages.yml`.
  `rendered-html.test.mjs` đọc thẳng mã nguồn (qua `tests/app-source.mjs`, gộp prototype.js và teacher.js).
- **Test database:** `npm ci --prefix tests/db` rồi `node --test tests/db/rls.test.mjs`. Chạy toàn bộ migration trong PGlite
  (Postgres trong Node, dưới 1 giây) và kiểm tra RLS + hàm SQL. Thêm migration mới thì thêm test vào đây;
  Supabase (auth, storage, role) được giả lập trong `tests/db/supabase-harness.mjs`.
- `node --check public/app/src/<file>.js` để kiểm cú pháp.
- **So ảnh màn hình** (khi dọn CSS hoặc sửa code mà giao diện không được đổi): `node tools/visual/snapshot.mjs <trước>` trên
  `main`, sửa xong chụp `<sau>`, rồi `node tools/visual/compare.mjs <trước> <sau>`. Chụp bản demo bằng Chrome có sẵn,
  không cần cài gói. Không phủ hộp thoại, hover, focus và dữ liệu thật.
