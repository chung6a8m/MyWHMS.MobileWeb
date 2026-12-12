# MW-01B — Tích hợp đọc cùng origin

## Phạm vi

Bootstrap `mobile-v1`, đăng nhập MVC với return URL dưới `/m/`, khóa phiên và phục hồi trong trang, phân trang và tra cứu, SalesOrder List/Retrieve và Caddy dev. Màn xem trước đơn mới dùng bộ nhớ trang theo tài khoản và bị khóa khi mất quyền danh mục hoặc kho đã chọn. Lưu Draft thật thuộc MW-01C. [Roadmap](../roadmap/ROADMAP.md) · [API contract](../engineering/API_CONTRACT.md) · [Caddy dev](../engineering/DEPLOYMENT.md#4-hai-profile-dev-trên-laptop).

## Ảnh hưởng và bằng chứng tái sử dụng

G02 cho routing Caddy/Vite và login cùng origin. G03 cho Bootstrap, cookie/CSRF, expected account, account cache và phản hồi đến muộn. G04 cho lookup cùng List/Retrieve, cấu trúc JSON và số dạng chuỗi. G05 cho quyền hiệu lực và kho bị thu hồi. G10 ghi provenance và giới hạn. Demo regression chạy lại vì sửa shell/session và editor dùng chung.

Backend tham chiếu và qualification publish dùng merge `a4e97dcfbf9cece6e669bac209683628fe7c45a2`, có Main CI PASS. Evidence backend tại `1940a1e12ce4689be72039897e8f76838dc3e082` vẫn được dùng cho phần kiểm tra contract backend trước khi có client. [MW-BE-01](MW-BE-01.md).
