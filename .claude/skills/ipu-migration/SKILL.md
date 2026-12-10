---
name: ipu-migration
description: Dùng khi cần đổi database IPU (bảng, cột, policy RLS, hàm). Tạo migration mới đúng quy ước kèm verify và rollback; không chạy lên Supabase thật.
---

# Tạo migration cho web IPU

Quy ước của repo: chỉ **thêm** migration mới, không sửa migration cũ. Claude viết file, Thầy chạy trong Supabase SQL Editor.

## Các bước

1. Xem số thứ tự cuối: `ls supabase/migrations | tail -3`. Số tiếp theo là NNN + 1 (ví dụ sau `053` là `054`).
2. Đọc migration gần nhất liên quan tới bảng sắp đổi, và policy RLS hiện có, để không phá quyền (HV chỉ đọc dữ liệu của chính mình).
3. Tạo `supabase/migrations/YYYYMMDD_NNN_ten_ngan.sql` (ngày là ngày hôm nay). Viết SQL an toàn khi có dữ liệu thật: ưu tiên `if not exists`, không xoá cột/bảng đang dùng, bật RLS cho bảng mới.
4. Tạo `supabase/scripts/verify_NNN_ten_ngan.sql`: các câu `select` chỉ-đọc để Thầy kiểm tra sau khi chạy (cột có tồn tại, policy có đủ, số dòng hợp lý).
5. Tạo `supabase/scripts/rollback_NNN_ten_ngan.sql`: cách hoàn tác. Nếu thay đổi không hoàn tác được an toàn, ghi rõ trong file và nói với Thầy trước.
6. Thêm một dòng vào bảng của `supabase/QUERY_INDEX.md` theo đúng mẫu các dòng khác (tên `IPU NN — ...`, file nguồn, chạy khi nào, chạy lại được không).
7. Nếu thay đổi chạm dữ liệu lớp thật (lớp `WS ONL 123 DEMO`, `OFF_W & S OFF 124`), nói rõ trong phần giải thích và đề nghị Thầy sao lưu trước.

## Không làm

- Không chạy SQL lên Supabase thật, không dùng service-role key hay access token.
- Không sửa file migration đã có.
- Không tạo "bản vá" cho giáo án; giáo án chỉ dùng phiên bản (revision).

## Báo cáo cho Thầy (tiếng Việt, ngắn)

Nói rõ: đổi gì, vì sao, chạy file nào theo thứ tự nào, chạy `verify` thấy gì là đúng, và rủi ro nếu có.
