-- KIỂM TRA sau khi chạy IPU 51 (chỉ đọc).
-- Khối 1: so "đã lưu" với "tính theo lịch" cho từng lớp. Cột tinh_theo_lich phải bằng buổi mà web
-- đang hiển thị cho lớp đó (web dùng cùng cách tính).
select c.class_id, c.name, c.status as trang_thai_lop, c.starts_on, c.schedule_days,
       c.current_session as da_luu,
       public.class_progress_session(c.class_id) as tinh_theo_lich
from public.classes c
order by c.class_id;

-- Khối 2 (tuỳ chọn, CÓ GHI): ghi con số tính theo lịch vào current_session cho các lớp upcoming/in_progress.
-- Chỉ tăng, không đổi trạng thái lớp. Trả về số lớp được cập nhật. Có thể chạy lại bất cứ lúc nào.
-- select public.sync_class_progress();
