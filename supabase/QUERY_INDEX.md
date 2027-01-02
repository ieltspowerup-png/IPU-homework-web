# Danh mục query Supabase — IPU

Khi tạo query trong **Supabase SQL Editor**, đặt đúng tên ở cột bên trái theo
danh sách này. Như vậy mỗi lần cần kiểm tra hoặc sửa, đội IPU có thể tìm đúng
query theo chức năng thay vì nhớ tên file kỹ thuật.

| Tên hiển thị trong Supabase | File nguồn | Chạy khi nào | Có thể chạy lại? |
| --- | --- | --- | --- |
| `IPU 01 — Nền tảng dữ liệu` | `migrations/20260804_001_ipu_core.sql` | Một lần đầu tiên | Không |
| `IPU 02 — Lịch sử lớp & mã đề thi` | `migrations/20260804_002_history_and_exam_assignments.sql` | Sau IPU 01 | Không |
| `IPU 03 — Đăng nhập & phân quyền` | `migrations/20260804_003_auth_and_rls.sql` | Sau khi đã có Auth user đầu tiên | Không, trừ khi cần sửa policy có chủ đích |
| `IPU 04 — Trường dữ liệu demo hoàn chỉnh` | `migrations/20260814_004_live_demo_fields.sql` | Sau IPU 01–03 | Có; an toàn |
| `IPU 05 — Nạp dữ liệu demo chuẩn` | `seeds/20260804_demo_data.sql` | Sau IPU 04 | Có; cập nhật dữ liệu demo theo mã ID |
| `IPU 06 — Liên kết giáo viên, tư vấn & lớp` | `migrations/20260814_005_link_demo_staff.sql` | Sau khi tạo nhân sự thật | Có; an toàn |
| `IPU 07 — Soạn giáo án & ảnh đề trực tiếp trên web` | `migrations/20260815_006_curriculum_authoring.sql` | Sau IPU 01–06 | Một lần |
| `IPU 08 — Lưu dữ liệu nghiệp vụ hoàn toàn trên Supabase` | `migrations/20260815_007_full_persistence.sql` | Sau IPU 07 | Một lần |
| `IPU 09 — Bài làm nháp, phiên bản nộp và khoá chấm bài` | `migrations/20260815_008_submission_workspace.sql` | Sau IPU 08 | Có; an toàn |
| `IPU 10 — Khoá bài và xuất bản feedback` | `migrations/20260815_009_marking_persistence.sql` | Sau IPU 09 | Có; an toàn |
| `IPU 11 — Ngày nghỉ chung và lớp ngoại lệ` | `migrations/20260815_010_calendar_exceptions.sql` | Sau IPU 10 | Có; an toàn |
| `IPU 12 — Phân quyền giáo án lớp và task Giáo viên` | `migrations/20260815_011_class_task_boundaries.sql` | Sau IPU 11 | Một lần |
| `IPU 13 — CRM tạo học viên và quyền truy cập tư vấn` | `migrations/20260815_012_crm_students.sql` | Sau IPU 12 | Một lần |
| `IPU 14 — Tài liệu GV, folder lớp & chứng chỉ` | `migrations/20260815_013_documents_and_certificates.sql` | Sau IPU 13 | Một lần |
| `IPU 15 — Lịch sử lớp, mã đề & trạng thái chứng chỉ` | `migrations/20260815_014_history_exam_and_certificate_state.sql` | Sau IPU 14 | Một lần |
| `IPU 16 — Áp dụng giáo án theo từng lớp` | `migrations/20260815_015_curriculum_rollout.sql` | Sau IPU 15 | Một lần |
| `IPU 17 — Phiên bản giáo án thật` | `migrations/20260815_016_curriculum_revisions.sql` | Sau IPU 16 | Một lần |
| `IPU 37 — Pool học viên dùng chung cho Team Tư vấn` | `migrations/20260915_037_advisor_shared_student_pool.sql` | Sau IPU 01–36 | Một lần |
| `IPU 38 — Mẫu phản hồi cá nhân của Giáo viên` | `migrations/20260915_038_teacher_feedback_templates.sql` | Sau IPU 01–37 | Một lần |
| `IPU 39 — Ghi âm feedback Speaking` | `migrations/20261002_039_speaking_feedback_audio.sql` | Sau IPU 03 và IPU 10 | Một lần |
| `IPU 40 — Hòm thư bài nộp thêm của Học viên` | `migrations/20261009_040_student_extra_inbox.sql` | Sau IPU 01–15 và IPU 39 | Có thể chạy lại an toàn |
| `IPU 54 — Kiểm tra link bài nộp ở máy chủ` | `migrations/20261210_054_validate_submission_links.sql` | Sau IPU 04; không đổi dữ liệu cũ | Có thể chạy lại an toàn |
| `IPU 55 — Giới hạn đăng nhập sai bằng SĐT` | `migrations/20261210_055_student_login_attempts.sql` | Trước khi deploy lại Edge Function `ipu-student-login` | Có thể chạy lại an toàn |
| `IPU 56 — Gửi bài nộp thêm trong một bước` | `migrations/20261210_056_submit_student_extra_work.sql` | Sau IPU 40; nên sau IPU 54 | Có thể chạy lại an toàn |
| `IPU 57 — Máy chủ tự quyết trạng thái nộp bài` | `migrations/20261210_057_server_decides_submission_status.sql` | Sau IPU 52; nên sau IPU 56 | Có thể chạy lại an toàn |
| `IPU 59 — Bỏ sao lưu Google Drive của HV` | `migrations/20261215_059_drop_student_google_drive.sql` | Sau khi web mới đã deploy và đã xoá Edge Function `ipu-google-drive` | Có thể chạy lại an toàn; **xoá hẳn dữ liệu kết nối Drive** |
| `IPU 60 — GV đánh dấu "đã chấm" cho mọi bài Google Docs` | `migrations/20261215_060_external_reviews_all_docs_tasks.sql` | Sau IPU 46 và IPU 49 | Có thể chạy lại an toàn; không đổi dữ liệu |
| `IPU 63 — Chặn chiếm tài khoản nhân sự qua hồ sơ học viên` | `migrations/20270102_063_protect_student_account_link.sql` | Sau IPU 24; chạy càng sớm càng tốt, rồi deploy lại `ipu-student-login` | Có thể chạy lại an toàn; không đổi dữ liệu |
| `IPU T — Liên kết tài khoản kiểm thử` | `templates/link-test-accounts.sql` | Chỉ khi cần tài khoản test Thầy Trí/HV-001 | Có, sau khi thay UUID |

## Quy tắc thêm query mới

1. Không sửa trực tiếp một query đã chạy nếu thay đổi cấu trúc dữ liệu.
2. Tạo file mới với số tiếp theo, ví dụ `IPU 07 — ...`.
3. Đặt phần đầu query theo mẫu:

```sql
-- QUERY TITLE: IPU 07 — Tên chức năng
-- PURPOSE: Mục đích thay đổi.
-- RUN: Chạy một lần / Có thể chạy lại an toàn.
-- DEPENDS ON: IPU 01, IPU 03.
```

4. Luôn ghi query vào danh mục này trước khi chạy trên Supabase.

## Thứ tự nạp dữ liệu hiện tại

`IPU 01` → `IPU 02` → `IPU 03` → `IPU 04` → `IPU 05` → `IPU 06` → `IPU 07` → `IPU 08` → `IPU 09` → `IPU 10` → `IPU 11` → `IPU 12` → `IPU 13` → `IPU 14` → `IPU 15` → `IPU 16` → `IPU 17` → `IPU 39` → `IPU 40`.

`IPU T` không thuộc luồng production; chỉ hỗ trợ tài khoản kiểm thử.

- `IPU 61` (`20270102_061_fix_teacher_document_file_read.sql`): sửa luật đọc tệp tài liệu của GV. Chưa chạy trên Supabase.
- `IPU 62` (`20270102_062_storage_rules_for_class_and_curriculum_images.sql`): sửa quyền ảnh đề của lớp, ảnh giáo án, kho tài liệu GV. Chưa chạy trên Supabase.
- `IPU 64` (`20270102_064_handover_notes_staff_only.sql`): ghi chú bàn giao chỉ nhân sự đọc. Chưa chạy trên Supabase.
