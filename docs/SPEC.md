# IPU web — Spec v0.1 (nháp, đang bàn)

Nguồn: trao đổi giữa chủ dự án và Claude, 2026-12-10. Phần "Cần xác nhận" là chỗ chưa chốt.

## 1. Mục tiêu

Một nơi duy nhất để HV nộp link bài tập, GV theo dõi và mở link chấm, tư vấn theo dõi để gọi nhắc, team Aca quản lý giáo án. Thay cho việc link nộp mỗi nơi một kiểu như trước.

## 2. Vai trò

| Role | Việc cốt lõi | Tiêu chí thành công |
|---|---|---|
| HV | Nộp link bài, xem bài đã nộp, xem tiến độ | Nhìn vào biết đã nộp chưa, còn bài nào, hạn khi nào; không phải hỏi GV hay tư vấn |
| GV | Thấy HV nào đã nộp, mở link ở một nơi, bấm "đã chấm" | Không phải đi tìm link; biết bài nào chờ chấm |
| Tư vấn | Xem tình trạng lớp và HV để gọi nhắc; các việc CRM liên quan | Giao diện và chức năng gần với CRM phổ biến; vào được từng lớp xem tiến độ làm bài |
| Team Aca | Soạn và cập nhật giáo án | Cập nhật giáo án an toàn, chọn được phạm vi áp dụng |

## 3. Luồng cốt lõi

1. HV dán link Google Docs (Writing) hoặc link video (Speaking) vào bài của mình.
2. GV thấy bài chờ chấm, mở link, chấm trực tiếp trên Google Docs.
3. GV quay lại web, bấm "đã chấm". Web chỉ theo dõi trạng thái, không chấm trong web.
4. Tư vấn xem tình trạng nộp của lớp và HV, gọi nhắc HV chưa nộp hoặc trễ.

## 4. Giáo án — 4 phương án cập nhật (Team Aca)

1. Cập nhật trước, để đó; lớp mới khai giảng sau này mới áp dụng.
2. Cập nhật diện rộng, mọi lớp.
3. Cập nhật một số lớp đang học đã chọn, đồng thời áp dụng cho các lớp khai giảng sau.
4. Làm giáo án mới, để đó (chưa áp dụng cho lớp nào).

**Quy tắc chốt:** cập nhật giáo án chỉ ảnh hưởng các buổi mới (chưa học tới). Nội dung buổi lớp đã học qua không bị đổi, bài HV đã nộp và đã chấm được giữ nguyên. (Migration `050_apply_revision_future_sessions_only` đã đi theo hướng này; cần test xác nhận.)

Ghi chú: repo đã có nền tảng cho việc này (phiên bản giáo án, chế độ xuất bản, rollout, áp dụng cho buổi tương lai). Cần đối chiếu 4 phương án với code hiện có và viết test.

## 5. Quy mô và hạ tầng

- Mỗi lớp tối đa 14 HV.
- Mục tiêu: 200 đến 300 người truy cập cùng lúc, đăng nhập ổn định, giờ cao điểm vào buổi tối.
- Hiện dùng Supabase gói free; từng bị khóa truy cập vì quá egress. Sẽ chuyển sang nền tảng trả phí, **chưa quyết định nền tảng**.

## 6. Dọn dẹp kỹ thuật

Web đã bị sửa chắp vá nhiều; cần một đợt dọn: test các luồng chính trước, tách `prototype.js` theo vai trò, gom CSS, bỏ lớp hosting thừa. Chi tiết xem đánh giá tổng quan trong cuộc trao đổi.

## 7. Quyết định đã chốt

- Giáo án đổi chỉ áp dụng cho buổi mới; không đổi nội dung đã học (xem mục 4).
- **Tư vấn là role quyền cao nhất về vận hành:** tạo lớp (xếp lớp), gán GV, chọn giáo án, quản lý tài khoản HV. Không có role admin thứ năm.
  - Hệ quả: quyền của tư vấn phải được kiểm soát chặt bằng RLS và Edge Function, và phải có test.
- **Tiến độ và task "không tính vào cam kết"** (2026-12-10):
  - Sổ tay học tập của HV (tổng, từng buổi, dấu trang buổi): **không đếm** task Team Aca tắt "tính vào cam kết".
  - Màn hình Tiến độ cả lớp của GV và tư vấn: **giữ nguyên, vẫn đếm** các task này (đúng hạn / trễ / chưa nộp).
    Lưu ý: hai màn hình có thể ra số khác nhau cho cùng một HV; đây là chủ ý.

## 8. Cần xác nhận

- Nền tảng sau khi di dời (nâng gói Supabase hay chuyển hẳn). Chưa quyết.
- Chi tiết công việc của tư vấn (nhắc học phí, chăm sóc, nhật ký gọi...). **Chủ dự án sẽ bàn với team tư vấn rồi bổ sung.**
- Có cần tách quyền trong nhóm tư vấn (người chỉ chăm sóc vs người xếp lớp/quản lý tài khoản) không.
