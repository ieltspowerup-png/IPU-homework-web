# IPU IELTS Power Up

Web giao và nộp bài tập của IPU cho 4 vai trò: học viên, giáo viên, tư vấn, Team học thuật.
Giao diện là JavaScript thuần chạy trên GitHub Pages; dữ liệu, đăng nhập, Storage và các hàm máy chủ nằm trên Supabase.

## Mã nguồn

- `public/app/` — toàn bộ ứng dụng (xem `CLAUDE.md` để biết từng file làm gì).
- `supabase/migrations/` — migration database theo thứ tự; chạy tay trong Supabase SQL Editor, xem `supabase/QUERY_INDEX.md`.
- `supabase/functions/` — Edge Function (đăng nhập bằng số điện thoại, Google Drive, kiểm tra quyền Google Docs…).
- `supabase/seeds/`, `supabase/templates/` — SQL mẫu/thiết lập, không chứa khoá thật.
- `tests/` — test chạy bằng `node --test`; `tests/db/` chạy toàn bộ migration trong PGlite.
- `docs/SPEC.md` — đặc tả nghiệp vụ và các quyết định đã chốt.

Địa chỉ cũ `…chatgpt.site` (ChatGPT Sites/Vinext) vẫn chạy một bản cũ, chưa được cập nhật nữa. Phần hosting Vinext đã được
xoá khỏi `main`. Khi muốn bỏ hẳn địa chỉ cũ: deploy nhánh `sites/chuyen-huong-sang-github-pages` (còn giữ vỏ Vinext,
trang web được thay bằng trang chuyển sang GitHub Pages) lên ChatGPT Sites một lần, rồi bỏ địa chỉ cũ khỏi CORS của Edge Function.

## Chạy thử trên máy

Cần Node.js 22. Không cần cài gói cho app: chỉ cần phục vụ thư mục `public/app` qua HTTP, ví dụ
`python3 -m http.server 8000 -d public` rồi mở `http://localhost:8000/app/`.
Để đăng nhập thật, tạo `public/app/auth-config.json` (không commit) với `url` và `publishableKey` của project Supabase.

Kiểm tra:

```bash
node --test tests/*.test.mjs
npm ci --prefix tests/db && node --test tests/db/rls.test.mjs
```

## Bảo mật

Không bao giờ commit khoá thật, service-role key, access token hay file `.env*`. Khoá publishable được phép nằm trong trình duyệt;
quyền dữ liệu do Supabase Auth + RLS quyết định. Secret của Edge Function cấu hình trong Supabase, không viết vào code.

## Deploy (GitHub Pages)

Workflow `.github/workflows/pages.yml` tự đóng gói `public/app` và deploy mỗi khi có commit mới trên `main`.

Thiết lập một lần:
1. Settings > Pages > Source: **GitHub Actions**.
2. Settings > Secrets and variables > Actions > tab **Variables**: thêm `SUPABASE_URL` và `SUPABASE_PUBLISHABLE_KEY` (khoá publishable, không phải service-role).
3. Địa chỉ web: `https://ieltspowerup-png.github.io/IPU-homework-web/app/`.
4. Supabase: Authentication > URL Configuration, đặt Site URL và thêm Redirect URL theo địa chỉ trên; hàm `ipu-google-drive` cần biến `IPU_SITE_ORIGIN=https://ieltspowerup-png.github.io/IPU-homework-web/` và được deploy lại.

`public/app/auth-config.json` được workflow tạo lúc build, không commit vào repo.
