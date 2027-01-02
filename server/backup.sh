#!/bin/sh
# Sao lưu database VÀ tệp tải lên của bản chạy bằng docker compose. Web tạm dừng trong lúc chép để hai phần khớp nhau.
#   sh server/backup.sh
#   BACKUP_DIR=/duong/dan  nơi để bản sao (mặc định ~/ipu-sao-luu)
#   KEEP=14                số bản mới nhất được giữ lại
set -eu
umask 077 # bản sao chứa dữ liệu học viên
backups=${BACKUP_DIR:-$HOME/ipu-sao-luu}
mkdir -p "$backups"
backups=$(cd "$backups" && pwd)
cd "$(dirname "$0")"

# Khôi phục dở dang: database đang trống hoặc thiếu, không được chụp đè và không được bật web.
if [ -e .dang-khoi-phuc ] && [ "${KEEP_STOPPED:-}" != 1 ]; then
  echo "Chưa sao lưu: lần khôi phục trước chưa xong. Chạy lại restore.sh cho xong trước." >&2
  exit 1
fi

name=ipu-$(date +%Y%m%d-%H%M%S)
work=$backups/.dang-chep-$name
[ ! -e "$backups/$name" ] || { echo "Đã có bản sao $name, hãy chạy lại sau một giây." >&2; exit 1; }
mkdir "$work"

finish() {
  status=$?
  rm -rf "$work"
  # Khôi phục gọi script này với KEEP_STOPPED=1 để không ai ghi thêm trước khi database bị thay.
  if [ "$status" -ne 0 ] || [ "${KEEP_STOPPED:-}" != 1 ]; then docker compose start app || status=1; fi
  [ "$status" -eq 0 ] || echo "SAO LƯU KHÔNG THÀNH CÔNG." >&2
  exit "$status"
}
docker compose up -d --wait db
trap finish EXIT
trap 'exit 1' INT TERM HUP
docker compose stop app
docker compose exec -T db pg_dump -U postgres -Fc ipu < /dev/null > "$work/database.dump"
docker compose run --rm --no-deps -T app tar -C /app/store -czf - files < /dev/null > "$work/files.tar.gz"
mv "$work" "$backups/$name"
echo "Đã sao lưu vào $backups/$name"

# Chỉ xoá bớt đúng các thư mục do script này tạo.
ls -d "$backups"/ipu-????????-?????? | sort -r | tail -n +"$((${KEEP:-14} + 1))" | while IFS= read -r old; do rm -rf "$old"; done
