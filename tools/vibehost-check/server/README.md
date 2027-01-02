# Máy chủ riêng của IPU: cài đặt, sao lưu, khôi phục

Một chương trình (web + máy chủ) và một database PostgreSQL 16. Web, API và tệp dùng chung một địa chỉ.

> **Chưa dùng cho dữ liệu thật.** Phần giao diện nói chuyện với máy chủ này (việc T7) phải được gộp vào trước,
> việc chuyển dữ liệu (T9) và chạy thử 4 vai trò (T10) phải xong.

## Cần giữ hai thứ

| Thứ | Nằm ở đâu |
|---|---|
| Database (tài khoản, học viên, bài, điểm, học phí) | PostgreSQL |
| Tệp đã tải lên (ảnh, ghi âm, tài liệu) | thư mục `/app/store` |

Mất một trong hai là mất dữ liệu. Sao lưu phải gồm **cả hai**.

## Cách 1: Vibe Host

Chưa chạy thử trọn vẹn bản này trên Vibe Host. Các bước:

1. Tạo database PostgreSQL 16.
2. Tạo website từ kho GitHub, dùng file `Dockerfile` ở thư mục gốc.
3. Khai **thư mục dữ liệu bền**: `/app/store`. Làm trước khi có người tải tệp lên.
4. Đặt biến môi trường (đánh dấu là bí mật):

   | Tên | Giá trị |
   |---|---|
   | `DATABASE_URL` | chuỗi kết nối tài khoản quản trị của database vừa tạo |
   | `TRUST_PROXY` | `1` (thiếu thì mọi người bị tính chung một địa chỉ, dễ bị khoá đăng nhập oan) |
   | `ADMIN_EMAIL` | email của Tổng tài đầu tiên |
   | `ADMIN_PASSWORD` | mật khẩu từ 12 ký tự |

5. Deploy. Mở `https://<địa chỉ web>/api/health`, thấy `{"ok":true}` là chạy.
6. Đăng nhập bằng tài khoản Tổng tài, đổi mật khẩu, rồi **xoá** `ADMIN_EMAIL` và `ADMIN_PASSWORD`.

**Sao lưu trên Vibe Host chưa có cách làm sẵn trong dự án này.** Trước khi đưa dữ liệu thật lên, hỏi Mắt Bão bằng văn bản:
có sao lưu tự động **cả database lẫn thư mục `/app/store`** không, giữ bao lâu, đặt ở đâu, khôi phục thế nào.
Rồi thử khôi phục một lần. Hai file `backup.sh`, `restore.sh` bên dưới chỉ dùng cho VPS.

## Cách 2: VPS bất kỳ (có Docker và Docker Compose)

Các lệnh chạy trong thư mục mã nguồn trên VPS.

```sh
cp server/env.example server/.env
nano server/.env                      # điền mật khẩu database, tên miền, tài khoản Tổng tài
chmod 600 server/.env
cd server
docker compose --profile https up -d --build
```

Tên miền phải trỏ về VPS và mở cổng 80, 443. Đã có sẵn nginx hay proxy khác thì bỏ `--profile https`,
cho proxy chuyển tới `127.0.0.1:3000`. Đăng nhập được rồi thì xoá ba dòng `ADMIN_...` trong `.env`
và chạy lại `docker compose --profile https up -d`.

Cập nhật bản mới: `git pull` rồi chạy lại đúng lệnh `up -d --build` ở trên.

**Không bao giờ chạy `docker compose down -v`**: chữ `-v` xoá luôn database và tệp.

### Sao lưu

```sh
sh server/backup.sh
```

- Web tạm dừng trong lúc chép (lâu hay mau tuỳ lượng tệp), nên chạy vào ban đêm.
- Mỗi lần tạo một thư mục trong `~/ipu-sao-luu` gồm `database.dump` và `files.tar.gz`. Giữ 14 bản mới nhất.
- Tự chạy 2 giờ sáng hằng ngày: gõ `crontab -e`, thêm dòng (sửa đường dẫn):
  `0 2 * * * cd /duong/dan/ma-nguon && sh server/backup.sh >> $HOME/ipu-sao-luu.log 2>&1`
- **Chép bản sao sang một nơi khác ngoài VPS** (ổ cứng riêng, máy chủ thứ hai ở Việt Nam). Bản sao nằm cùng máy
  thì máy hỏng là mất cả. Bản sao chứa dữ liệu cá nhân: không gửi qua chat, email hay cho AI.
- Giữ riêng file `server/.env`; nó không nằm trong bản sao.

### Khôi phục

```sh
sh server/restore.sh ~/ipu-sao-luu/ipu-20270102-020000
```

Gõ `KHOI PHUC` để đồng ý. Mọi thứ nhập **sau** lúc sao lưu sẽ mất. Script tự chụp thêm một bản hiện trạng trước,
và mọi người phải đăng nhập lại. Nếu báo chưa xong thì web đang tắt: sửa lỗi rồi chạy lại đúng lệnh đó.

Trên máy mới: cài như trên (không cần điền `ADMIN_...`), chép thư mục bản sao sang, rồi khôi phục.

**Hãy thử khôi phục ít nhất một lần trên máy thử trước khi tin vào bản sao.**

## Khôi phục khi database hỏng

Nếu `restore.sh` dừng ở bước chụp hiện trạng vì database đã hỏng, chạy `SKIP_SNAPSHOT=1 sh server/restore.sh <thư mục bản sao>`.
