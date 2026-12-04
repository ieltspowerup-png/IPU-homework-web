-- KIỂM TRA SAU IPU 53 (chỉ đọc): so sánh cột status (tự động) với learning_status (Tư vấn đặt tay) và trạng thái dự kiến.
select c.name as lop, c.status as status_enum, c.learning_status as learning_status_chu,
       public.class_status_target(c.class_id) as se_thanh
from public.classes c order by c.name;
