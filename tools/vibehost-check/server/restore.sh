#!/bin/sh
# Đưa database và tệp tải lên về đúng như một bản sao. MỌI THỨ nhập sau lúc sao lưu sẽ mất.
# Trước khi ghi đè, script tự chụp thêm một bản của hiện trạng.
#   sh server/restore.sh ~/ipu-sao-luu/ipu-20270102-010000
set -eu
umask 077
[ $# -ge 1 ] || { echo "Cách dùng: sh server/restore.sh <thư mục bản sao> [--yes]" >&2; exit 2; }
[ -s "$1/database.dump" ] && [ -s "$1/files.tar.gz" ] || { echo "Thư mục này không có đủ database.dump và files.tar.gz: $1" >&2; exit 1; }
source_dir=$(cd "$1" && pwd)
if [ "${2:-}" != --yes ]; then
  [ -t 0 ] || { echo "Cần xác nhận: thêm --yes." >&2; exit 1; }
  printf 'Dữ liệu hiện tại sẽ bị thay bằng bản %s.\nGõ KHOI PHUC để làm tiếp: ' "$source_dir"
  read -r answer
  [ "$answer" = "KHOI PHUC" ] || { echo "Đã huỷ."; exit 1; }
fi
backups=${BACKUP_DIR:-$HOME/ipu-sao-luu}
mkdir -p "$backups"
backups=$(cd "$backups" && pwd)
cd "$(dirname "$0")"

# Kiểm bản sao đọc được TRƯỚC khi đụng vào dữ liệu đang có.
tar -tzf "$source_dir/files.tar.gz" > /dev/null
docker compose up -d --wait db < /dev/null
docker compose exec -T db pg_restore --list < "$source_dir/database.dump" > /dev/null

# SKIP_SNAPSHOT=1: dùng khi database hỏng tới mức không chụp được hiện trạng.
# Web đang chạy nghĩa là đã được bật lại sau lần dở, có thể có dữ liệu mới: vẫn phải chụp.
running=$(docker compose ps -q --status running --status restarting app < /dev/null)
if [ -e .dang-khoi-phuc ] && [ -z "$running" ]; then
  # Database đang dở từ lần trước: chụp nó chỉ tạo ra "bản sao" hỏng nằm lẫn với bản tốt.
  echo "Lần khôi phục trước chưa xong: không chụp hiện trạng dở dang."
elif [ "${SKIP_SNAPSHOT:-}" = 1 ]; then
  echo "Bỏ qua bản chụp hiện trạng theo yêu cầu."
else
  echo "Chụp hiện trạng trước khi ghi đè..."
  # KEEP lớn để việc dọn bản cũ không xoá mất chính bản đang khôi phục.
  BACKUP_DIR=$backups KEEP=100000 KEEP_STOPPED=1 sh ./backup.sh
fi

failed() {
  status=$?
  [ "$status" -eq 0 ] || echo "KHÔI PHỤC CHƯA XONG. Web đang được để tắt; sửa lỗi ở trên rồi chạy lại đúng lệnh này." >&2
  exit "$status"
}
trap failed EXIT
trap 'exit 1' INT TERM HUP
sql() { docker compose exec -T db psql -q -v ON_ERROR_STOP=1 -U postgres "$@"; }
docker compose stop app < /dev/null
: > .dang-khoi-phuc
sql -d postgres -c 'drop database if exists ipu with (force)' < /dev/null
sql -d postgres -c 'create database ipu' < /dev/null
# Các role nằm ngoài database nên phải có trước khi nạp.
sql -d ipu -f - < sql/bootstrap.sql
docker compose exec -T db pg_restore --exit-on-error --single-transaction -U postgres -d ipu < "$source_dir/database.dump"
# Phiên đã đăng xuất sau lúc sao lưu không được sống lại.
sql -d ipu -c 'delete from ipu_server.sessions' < /dev/null
docker compose run --rm --no-deps -T app sh -c 'rm -rf /app/store/files && tar -C /app/store -xzf -' < "$source_dir/files.tar.gz"
rm -f .dang-khoi-phuc
docker compose start app < /dev/null
echo "Đã khôi phục từ $source_dir. Mọi người cần đăng nhập lại."
