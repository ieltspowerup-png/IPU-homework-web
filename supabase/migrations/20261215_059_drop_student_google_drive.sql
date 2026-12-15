-- QUERY TITLE: IPU 59 — Bỏ sao lưu Google Drive của học viên
-- PURPOSE: Chức năng sao lưu bài nộp lên Google Drive đã bị gỡ khỏi web. Xoá ba bảng chỉ phục vụ
--          chức năng đó (IPU 44, IPU 45), gồm cả token Google đã mã hoá của HV.
--          Không đụng tới bài nộp, điểm hay feedback. Các file đã sao lưu vẫn nằm trong Drive của HV.
-- RUN: Chạy một lần, SAU KHI web mới đã deploy và đã xoá Edge Function ipu-google-drive.
--      Chọn Without RLS. Có thể chạy lại an toàn.
--      KHÔNG HOÀN TÁC ĐƯỢC DỮ LIỆU: rollback chỉ tạo lại bảng trống.
-- DEPENDS ON: IPU 44, IPU 45.
-- ROLLBACK: supabase/scripts/rollback_059_drop_student_google_drive.sql

drop table if exists public.student_google_drive_backups;
drop table if exists public.student_google_oauth_states;
drop table if exists public.student_google_drive_connections;
