# Đánh giá chuyển web IPU sang Vibe Host (ngày 2027-01-02)

Thử trên máy và trên gói dùng thử Vibe Host (chỉ dữ liệu giả). Chưa đụng Supabase.

## Đã kiểm trên máy

Dựng database bằng PGlite (PostgreSQL 18 giả lập trong Node), user **không phải quản trị cao nhất**.

| Thử | Kết quả |
|---|---|
| User thường, không được tạo role | Dừng ngay ở bước tạo role |
| User được `CREATEROLE` (không superuser, không `BYPASSRLS`) | 63/63 file cấu trúc database chạy được |
| Bộ test phân quyền với user đó | 29/29 đạt |

Vậy database trên Vibe Host cần tối thiểu: user là chủ database và có `CREATEROLE`, PostgreSQL 16 trở lên.

Chưa được kiểm: phần `auth` và `storage` trong thử nghiệm này là bản giả. Phần thật của Supabase khi cài có thể đòi thêm quyền.

## Những gì web đang dựa vào Supabase

| Phần | Số lượng | Cách A (chạy phần của Supabase) | Cách B (viết máy chủ mới) |
|---|---|---|---|
| Bảng và luật phân quyền | 42 bảng, 85 luật, 83 hàm | Giữ nguyên | Giữ được nếu máy chủ đặt đúng người dùng cho mỗi lượt gọi |
| Đọc ghi dữ liệu, 18 lệnh đặc biệt | 1 file `data-gateway.js` | PostgREST, web gần như không đổi | Viết mới, đổi `data-gateway.js` |
| Đăng nhập | Supabase Auth | GoTrue | Viết mới, chuyển cả mật khẩu đã mã hoá |
| Tệp | 5 kho, 18 luật | storage-api | Viết mới |
| Chức năng máy chủ | 3 (quản trị nhân sự, đăng nhập học viên, kiểm tra Google Docs) | Phải chạy được Deno | Gộp vào máy chủ mới |
| Cập nhật tức thời | 1 chỗ | Realtime, cần `wal_level = logical` | WebSocket, hoặc tải lại định kỳ |
| Việc chạy hằng ngày | 1 (tuỳ chọn) | `pg_cron` hoặc hẹn giờ trong máy chủ | Hẹn giờ trong máy chủ |

## Chỗ dễ vướng ở cách A

- `service_role` của Supabase cần `BYPASSRLS`. User không phải quản trị cao nhất thường không cấp được.
  Đường vòng khả dĩ: thêm luật riêng cho `service_role` ở các bảng và kho tệp mà chức năng máy chủ dùng. Chưa thử.
- Số thành phần phải chạy (PostgREST, GoTrue, storage, Deno, Realtime) so với gói dùng thử 1 app, 0,5 GB RAM:
  nhiều khả năng không đủ (ước đoán, chưa đo).

## Kết quả trên Vibe Host (gói dùng thử, 2027-01-02)

| Mục | Kết quả |
|---|---|
| Deploy từ GitHub với Dockerfile riêng | Đạt (Node 22) |
| WebSocket qua HTTPS | Đạt |
| Thư mục lưu bền sau khi deploy lại | Đạt |
| Phiên bản PostgreSQL | 16.16 |
| Quyền user database | superuser, `CREATEROLE`, `BYPASSRLS`, `REPLICATION` |
| `CREATE ROLE` (kể cả `NOINHERIT`, `BYPASSRLS`), `GRANT` + `SET ROLE` | Đạt |
| RLS + `security definer`, `pgcrypto`, `CREATE SCHEMA` | Đạt |
| `wal_level` | `replica`; trang tạo database có công tắc bật logical replication (chưa thử) |
| `pg_cron`, `pg_net` | Không có |

Chưa chạy trên database thật: 63 file cấu trúc và 29 test phân quyền (mới chạy trên máy).
Database không có cổng ra ngoài (port ngoài 0): cách đưa dữ liệu thật vào chưa kiểm.

Tài nguyên: gói thử 0,5 CPU / 512 MB. Database tối thiểu 0,3 CPU / 256 MB, nên app phải hạ còn 0,2 CPU.
Tự tạo database khi deploy thì báo vượt CPU; tạo tay trên trang web sau khi hạ CPU app thì được.
Đã dùng hết gói: 2/2 dịch vụ, không chạy thêm được thành phần nào.

App thử: `ipu-kiem-tra.n5.tinhgon.xyz` (công khai), database `ipu-kiem-tra-db`, mã ở nhánh `thu/vibehost-check`.

## Khuyến nghị

**Cách B** (một máy chủ gọn + một database), giữ nguyên luật phân quyền trong database và dùng thư viện đăng nhập có sẵn.

- Database không còn là rào cản cho cả hai cách.
- Cách A cần 4–5 thành phần chạy riêng, gói nhỏ không chứa nổi, và khó sửa lỗi hơn.
- Lưu ý khi viết máy chủ: user database là superuser nên **bỏ qua RLS**. Mỗi lượt gọi của người dùng phải chạy dưới
  role thường (`SET ROLE`) trong giao dịch, và có test cho việc này.

## Dữ liệu còn đi ra ngoài Việt Nam (rà mã nguồn ngày 2027-01-02)

**Thầy chốt ngày 2027-01-02: phạm vi chỉ là bỏ Supabase.** Các mục khác trong bảng này để tham khảo, không làm.
Riêng địa chỉ cũ `…chatgpt.site` cần xử lý trước khi xoá Supabase, vì có thể vẫn đang dùng Supabase.

Đây là rà kỹ thuật, không phải tư vấn pháp lý. Phạm vi bắt buộc cần người phụ trách pháp lý xác nhận.

| Nơi | Dữ liệu | Việc cần làm |
|---|---|---|
| Supabase | Tài khoản, mật khẩu đã mã hoá, học viên, điểm, học phí, tệp | Chuyển sang Vibe Host, sau đó xoá dự án Supabase |
| Địa chỉ cũ `…chatgpt.site` | Theo ghi chú dự án vẫn chạy bản cũ | Chuyển hướng hoặc gỡ, nếu không người dùng vẫn ghi vào hệ thống cũ |
| Google Docs / Drive | Bài học viên nộp bằng link, video, tài liệu | Quyết định: giữ, hay cho tải lên thẳng máy chủ ở Việt Nam |
| GitHub Pages | Giao diện web; máy chủ GitHub thấy địa chỉ IP người truy cập | Đưa giao diện lên Vibe Host |
| `esm.sh` | Chỉ tải thư viện Supabase, không gửi dữ liệu web | Bỏ cùng Supabase (cách B) hoặc lưu thư viện trong web (cách A) |
| YouTube, Quizlet | Người xem truy cập trực tiếp | Xác nhận có nằm trong yêu cầu không |

Dữ liệu mẫu trong kho GitHub công khai (`supabase/seeds/20260804_demo_data.sql`): email `@ipu.vn` và số điện thoại đánh theo
dãy, trông là dữ liệu giả. Nên xác nhận lại.

## Điều kiện trước khi đổi web chính

1. Mắt Bão xác nhận **bằng văn bản**: máy chủ, database và bản sao lưu đều đặt tại Việt Nam.
2. Có sao lưu tự động và đã thử khôi phục được.
3. Web chạy có HTTPS trên tên miền riêng.
4. Bản chạy thử qua hết các luồng của 4 vai trò.
5. Chuyển dữ liệu bằng script chạy trực tiếp giữa hai nơi; **không đưa dữ liệu thật hay khoá vào chat với AI** (máy chủ AI ở nước ngoài).
6. Đối chiếu số dòng và số tệp sau khi chuyển.
7. Giữ Supabase chỉ đọc một thời gian ngắn để quay lại được, rồi xoá.
8. Thu hồi toàn bộ khoá cũ (Supabase, Vibe Host đã lộ trong chat).
