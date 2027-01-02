# Máy chủ riêng thay Supabase (cách B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans to implement task by task.

**Goal:** Web IPU chạy trên một máy chủ Node + một PostgreSQL, không còn gọi Supabase.

**Architecture:** Giữ nguyên 60+ migration và luật RLS; lớp tương thích (`server/sql/compat.sql`) dựng `auth`, `storage`
và các role mà migration cần. Máy chủ nối database bằng role `authenticator` (không đặc quyền), mỗi yêu cầu chạy
trong giao dịch với `SET LOCAL ROLE`. Trình duyệt vẫn gọi qua `data-gateway.js`.

**Tech Stack:** Node 22, `pg`, PostgreSQL 16, Docker. Test bằng PGlite (`tests/db`).

**Spec:** `docs/vibehost-danh-gia.md`

## Global Constraints

- Chạy được trên Vibe Host và VPS bất kỳ: Dockerfile, cấu hình bằng biến môi trường, không dùng API riêng của nhà cung cấp.
- Không đưa dữ liệu thật, khoá, mật khẩu vào repo hay chat. Không chạy SQL lên Supabase.
- Không sửa migration cũ. Không đụng `main` (web thật); chỉ commit trên `feat/may-chu-rieng`.
- Thông báo cho người dùng bằng tiếng Việt.
- Hỏi Thầy trước khi deploy, tạo, xoá gì trên Vibe Host.

## Review Focus

- Yêu cầu không có hoặc sai token phải chỉ có quyền `anon`.
- Tên bảng/cột/hàm từ trình duyệt không được ghép thẳng vào SQL.
- Đăng nhập sai không cho biết email có tồn tại; thử nhiều lần bị chặn.
- Tài khoản bị khoá/xoá mất phiên ngay.
- Khởi động lại máy chủ không chạy lại migration đã chạy.

## Tasks

- [x] **T1. Nền database:** `server/sql/compat.sql`, `server/src/migrate.mjs` (`migrate(db) -> {applied}`), `server/src/db.mjs`
  (`asUser(db, userId, fn)`). Test `tests/db/server.test.mjs`.
- [x] **T2. Đăng nhập email + phiên + đổi mật khẩu:** `server/src/auth.mjs` (bcrypt qua `pgcrypto`, giữ được mật khẩu cũ;
  phiên là mã ngẫu nhiên, database chỉ lưu SHA-256), `server/src/app.mjs`, `server/src/index.mjs`.
- [x] **T3. Đọc/ghi dữ liệu và RPC:** `server/src/data.mjs` theo đúng các dạng gọi trong `tests/supabase-calls.test.mjs`
  (where, whereIn, order, limit, range, returning, single/maybeSingle, upsert onConflict, cột lồng nếu có).
- [x] **T4. Kho tệp:** 5 bucket lưu trên đĩa bền, quyền theo luật `storage.objects`, link ký có hạn.
- [x] **T5. Ba chức năng máy chủ:** `ipu-student-login`, `ipu-admin-staff`, `ipu-docs-access`.
- [x] **T6. Cập nhật tức thời:** `server/sql/changes.sql`, `server/src/changes.mjs`, `GET /api/changes` (web hỏi số phiên bản định kỳ).
- [x] **T7. `data-gateway.js` bản máy chủ riêng**, chọn bằng cấu hình; bản Supabase giữ nguyên.
- [x] **T8. Dockerfile, docker compose, sao lưu/khôi phục.**
- [x] **T9. Script chuyển dữ liệu + đối chiếu số dòng, số tệp** (Thầy chạy, dữ liệu không qua chat).
- [ ] **T10. Chạy thử 4 vai trò trên Vibe Host** (hỏi Thầy trước khi deploy).

Mỗi việc: viết test trước, chạy test, commit, rồi cho một agent kiểm định soát lại trước khi sang việc sau.
