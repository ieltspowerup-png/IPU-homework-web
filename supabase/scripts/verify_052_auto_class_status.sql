-- KIỂM TRA SAU IPU 52 (sau khi đã chạy sync_class_status()): xem trạng thái các lớp. Chỉ đọc.
select c.name as lop, c.status as trang_thai, c.current_session as buoi_da_luu, c.ends_on as ngay_ket_thuc,
       public.class_progress_session(c.class_id) as buoi_theo_lich
from public.classes c order by c.name;
