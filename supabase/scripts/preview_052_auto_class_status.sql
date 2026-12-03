-- XEM TRƯỚC IPU 52 (chỉ đọc, không đổi gì): lớp nào sẽ đổi trạng thái nếu chạy sync_class_status().
-- Chạy SAU khi đã chạy file migration 052 (để có các hàm), TRƯỚC khi gọi sync_class_status().
select c.name as lop, c.status as trang_thai_hien_tai,
       public.class_status_target(c.class_id) as se_thanh,
       public.class_progress_session(c.class_id) as buoi_theo_lich,
       coalesce(cu.session_count, 42) as tong_buoi,
       public.class_session_date(c.class_id, coalesce(cu.session_count, 42)) as ngay_buoi_cuoi_theo_lich
from public.classes c
left join public.curricula cu on cu.curriculum_id = c.curriculum_id
order by c.name;
