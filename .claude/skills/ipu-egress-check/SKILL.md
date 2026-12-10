---
name: ipu-egress-check
description: Dùng khi thay đổi bất kỳ chỗ nào tải dữ liệu từ Supabase (truy vấn, màn hình mới, danh sách), hoặc khi Thầy nhờ rà egress/hiệu năng. Đánh giá lượng dữ liệu mỗi người dùng tải.
---

# Kiểm tra egress cho web IPU

Mục tiêu: web chạy bền với 200–300 HV mỗi tháng trên Supabase (hiện gói Free). Mỗi lần mở màn hình không được tải thừa dữ liệu.

## Nơi các truy vấn nằm

- `public/app/src/supabase-auth.js` chứa phần lớn truy vấn Supabase (tìm bằng `grep -n "\.from('" public/app/src/supabase-auth.js`; ví dụ các bảng `curricula`, `curriculum_revisions`, `submissions`, `teacher_documents`).
- `public/app/src/prototype.js` là logic giao diện; lưu ý `Array.from(...)` ở đây không phải truy vấn.
- Edge Functions: `supabase/functions/ipu-google-drive`, `supabase/functions/ipu-student-login`.

## Câu hỏi phải trả lời cho mỗi thay đổi

1. Truy vấn nào được thêm, đổi hoặc bỏ? Có `select('*')` không? Nên chọn đúng cột cần.
2. Có `limit`, phân trang hoặc bộ lọc theo lớp/buổi không? Dữ liệu tăng theo số HV hay số buổi?
3. Có vi phạm quy tắc "HV chỉ tải dữ liệu của chính mình" và "chỉ tải dữ liệu lớp khi HV bấm vào lớp" không?
4. Có tải lại khi không cần (mỗi lần đổi tab, mỗi lần mở lại màn hình) không? Có thể dùng cache thiết bị hoặc `revision` để bỏ qua không?
5. Có tải cột lớn (nội dung giáo án, văn bản dài, JSON) cho danh sách chỉ cần tiêu đề không?
6. Ước lượng thô: số dòng × kích thước dòng × số lần mở mỗi ngày × số HV. Nêu giả định.

## Cách trình bày

Một bảng ngắn: màn hình, truy vấn, dữ liệu ước tính mỗi lần mở, rủi ro, cách giảm. Nếu không đo được, nói "ước lượng" rõ ràng và không bịa số.

Đây là bước đọc và phân tích. Không sửa code khi chưa đưa danh sách cho Thầy xem, trừ khi Thầy đã yêu cầu sửa.
