# Chuyển dữ liệu cũ sang máy chủ riêng

Công cụ chép tài khoản (giữ nguyên mật khẩu), dữ liệu và tệp từ Supabase sang máy chủ mới, rồi tự đối chiếu.
Supabase **chỉ bị đọc**, không bị sửa hay xoá gì. Mới thử bằng dữ liệu giả, **chưa chạy với dữ liệu thật**.

## 1. Chuẩn bị (lấy trong trang quản lý Supabase)

| Tên cần điền | Lấy ở đâu |
| --- | --- |
| `SOURCE_DATABASE_URL` | Nút **Connect** → chuỗi **Session pooler** (thay chỗ mật khẩu bằng mật khẩu database; ký tự đặc biệt như `@ # / ?` phải viết dạng mã, ví dụ `@` là `%40`) |
| `SOURCE_URL` | **Project URL**, dạng `https://....supabase.co` |
| `SOURCE_SERVICE_KEY` | **Project Settings → API Keys** → khoá bí mật (`service_role` hoặc `secret`) |
| `SOURCE_CA_FILE` | **Project Settings → Database → SSL** → tải chứng chỉ về, điền đường dẫn tới tệp đó |
| `DATABASE_URL` | Database của máy chủ mới (máy chủ đã có sẵn biến này) |
| `FILES_DIR` | Thư mục lưu tệp của máy chủ mới (mặc định `/app/store/files`) |

Khoá bí mật và mật khẩu mở được toàn bộ dữ liệu: **không gửi cho ai, không dán vào chat, không chụp màn hình**.

Chạy công cụ **ngay trên máy chủ mới** (nơi có `FILES_DIR`). Nếu chạy ở máy khác, tệp sẽ nằm ở máy đó.
Điền các giá trị vào `server/tools/chuyen-du-lieu.env` (chép từ `chuyen-du-lieu.env.example`), hoặc đặt làm biến môi trường.

## 2. Chạy

Trong thư mục chính của dự án (lần đầu: `npm install --prefix server`).

**Xem trước** (chỉ đọc Supabase, chưa chép gì):

    node server/tools/chuyen-du-lieu.mjs --xem-truoc

Kết quả cho biết số dòng, số tệp, tổng dung lượng và số mật khẩu kiểu lạ.
**Chú ý dung lượng tệp:** tải tệp tính vào băng thông (egress) của Supabase, vượt hạn mức có thể bị khoá.

**Chép thật:**

    node server/tools/chuyen-du-lieu.mjs

Thấy dòng `XONG. Số dòng, số tệp và dung lượng đã khớp.` là đạt.

- **Bị đứt hoặc báo lỗi tệp:** chạy lại đúng lệnh đó. Dữ liệu không bị nhân đôi, tệp đã tải không tải lại.
- **Báo lỗi khi đang chép dữ liệu:** máy chủ mới không bị đổi. Gửi dòng `LỖI` cho người hỗ trợ (xem lại trước, đừng gửi thông tin học viên).
- **Báo "đích đã có dữ liệu":** công cụ không tự ghi đè.

## 3. Ngày chuyển thật

Dữ liệu nhập vào web cũ **sau** khi chép sẽ không có ở máy mới. Vì vậy: báo mọi người ngừng dùng web, rồi mới chép.

Nếu trước đó đã chép thử, lấy bản mới nhất bằng:

    node server/tools/chuyen-du-lieu.mjs --ghi-de

`--ghi-de` **xoá toàn bộ dữ liệu đang có ở máy chủ mới** rồi chép lại. Đừng dùng sau khi mọi người đã bắt đầu làm việc trên máy mới.

## Cần biết

- Tài liệu "Tài liệu của tôi" của giáo viên (đã bỏ khỏi web) **không được chép**. Muốn chép thì thêm `--ke-ca-tai-lieu-gv`.
- Mọi người phải đăng nhập lại. Mật khẩu vẫn như cũ.
- "Mật khẩu không bắt đầu bằng `$2a$`" khác 0: những tài khoản đó có thể không đăng nhập được, cần thử hoặc đặt lại mật khẩu.
- Xong việc thì xoá tệp `chuyen-du-lieu.env`.
