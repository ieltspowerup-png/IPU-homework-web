# IPU IELTS Power Up — luật làm việc cho Claude Code

Web quản lý lớp và bài tập của IPU. Chủ dự án là "Thầy" (giáo viên, không phải lập trình viên chuyên nghiệp): hãy giải thích bằng tiếng Việt đơn giản, nói rõ cái gì thay đổi và vì sao. Claude đóng vai kỹ sư web kiêm người quản lý kế hoạch dài hạn, không vá lẻ tẻ.

## Kiến trúc (đã xác minh trong repo)

- `public/app/` là nguồn thật của ứng dụng (HV, GV, team giáo án "Aca", tư vấn). JS thuần trong `public/app/src/` (`main.js`, `prototype.js`, `supabase-auth.js`, ...), CSS nhiều file.
- CSS: sau khi sửa bất kỳ file nào trong `public/app/css-order.txt`, chạy `sh public/app/build-css.sh` để dựng lại `app.bundle.css` (thứ tự cascade quan trọng).
- `app/`, `worker/`, `build/` và các file config ở gốc chỉ là vỏ hosting Sites/Vinext cũ. Không sửa trừ khi được yêu cầu. Giữ nguyên `.openai/hosting.json`.
- Hosting hiện tại: **GitHub Pages** qua `.github/workflows/pages.yml`, tự deploy mỗi khi có commit mới trên `main`. Địa chỉ: https://ieltspowerup-png.github.io/IPU-homework-web/app/
- Backend: **Supabase** (project ref `lqmxopxvxgrsujebfpgj`, gói Free). DB + RLS + Edge Functions (`supabase/functions/ipu-google-drive`, `ipu-student-login`).
- Quy mô dự kiến: 200–300 HV mỗi tháng. Mọi thay đổi phải tính tới bền vững và **egress** của Supabase.

## Quy trình bắt buộc

1. **Không bao giờ đẩy thẳng lên `main`.** Làm trên nhánh, mở PR, chờ Thầy duyệt. Merge vào `main` là deploy thật cho HV.
2. **Database:** chỉ thêm migration mới, đặt tên `YYYYMMDD_NNN_ten.sql` trong `supabase/migrations/`, không sửa migration cũ. Mỗi migration mới kèm `verify_NNN_*.sql` và `rollback_NNN_*.sql` trong `supabase/scripts/`, và thêm một dòng vào `supabase/QUERY_INDEX.md`.
3. Claude **không tự chạy SQL lên Supabase thật.** Claude viết migration, Thầy chạy trong SQL Editor. Không dùng hay yêu cầu service-role key, access token; không commit `.env*`.
4. Trước khi đề xuất commit: `git status`, đọc toàn bộ diff; chạy `pnpm lint` và `pnpm test` khi thay đổi đụng tới code có test trong `tests/`.
5. Mỗi thay đổi phải ghi trong mô tả PR: (a) đổi gì, (b) ảnh hưởng **egress/hiệu năng**, (c) cần chạy migration nào không, (d) cách kiểm tra.

## Quy tắc dữ liệu

- Tài khoản HV chỉ đọc và tải **dữ liệu của chính mình**. HV học nhiều lớp hoặc lớp đã xong: chỉ tải dữ liệu của lớp khi HV bấm vào lớp, không tải trước.
- Giáo án: một giáo án gốc áp dụng cho nhiều lớp; chỉ dùng **phiên bản (version)**, không dùng "bản vá". Lớp đã mở giữ phiên bản cũ đến hết. Buổi đã qua không bao giờ bị đổi. GV chỉ thêm task riêng cho lớp mình, không sửa giáo án gốc.
- Trạng thái lớp tự chuyển "completed" theo lịch. Sau khi lớp completed, HV vẫn nộp bài theo hạn hiện có. GV vẫn được chấm sau hạn chấm.
- Từ 04/12/2026: HV **không soạn bài trên web**. Web chỉ để nộp link, nhập điểm, báo đã làm. Bài Writing nộp bằng link Google Docs; GV chấm ngay trong Google Docs. Không đưa ảnh vào đề bài trên web nữa.
- Chỉ "WS ONL 123 DEMO" và "OFF_W & S OFF 124" là lớp thật. Mọi lớp khác là dữ liệu demo.

## Giao diện (ghi nhớ quyết định đã chốt)

- **Không dùng emoji** ở bất kỳ đâu. Dùng icon silhouette tối giản, bộ hiện tại (Bộ 1, nét 2 px).
- Một theme thống nhất cho cả web: mỗi vai trò có màu nhấn riêng, nhưng nút, bố cục, font phải giống nhau. Không tạo kiểu riêng lẻ cho từng màn hình. Kích thước nút đồng nhất toàn web.
- Giao diện HV (đã chọn): "Sổ tay giấy", kem ấm + chữ tiêu đề Merriweather, sidebar chữ, thẻ buổi hôm nay + vòng tiến độ, trạng thái bằng hình khác nhau kèm chữ; mobile có thanh điều hướng dưới 4 mục.
- Trang chủ GV chỉ hiện việc cần chấm: ưu tiên, tổng chồng bài chờ chấm, bài sắp đến hạn chấm. Chi tiết theo lớp thuộc trang lớp.
- Khi cần chọn phương án thiết kế: làm một "lab" gồm **4 phương án cho mỗi chi tiết**, cùng phong cách hiện tại, để Thầy chọn.
- HV chủ yếu dùng laptop. Khi in hoặc xuất tài liệu: phải đọc tốt ở thang xám.

## Việc đang hoãn (đừng tự làm)

- Tính năng Google Drive (cập nhật `ipu-google-drive` cho địa chỉ GitHub Pages mới) đang tạm dừng.
- Chuyển nộp bài sang chế độ chỉ-link và sửa logic cập nhật giáo án: làm sau, hiện ưu tiên egress/hiệu năng.

## Ghi chú liên quan

- Repo `ieltspowerup-png/tracking-baitap` (Supabase `tlnuqeptlupzkbrutbah`) **không liên quan** tới web này. Không đụng vào.
- Việc đang chạy và các câu hỏi mở nằm ở `HANDOFF.md`.
