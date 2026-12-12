# MW-01B — Tích hợp đọc cùng origin

## Phạm vi

Bootstrap `mobile-v1`, đăng nhập MVC với return URL dưới `/m/`, khóa phiên và phục hồi trong trang, phân trang và tra cứu, SalesOrder List/Retrieve và Caddy dev. Màn xem trước đơn mới dùng bộ nhớ trang theo tài khoản và bị khóa khi mất quyền danh mục hoặc kho đã chọn. Lưu Draft thật thuộc MW-01C. [Roadmap](../roadmap/ROADMAP.md) · [API contract](../engineering/API_CONTRACT.md) · [Caddy dev](../engineering/DEPLOYMENT.md#4-hai-profile-dev-trên-laptop).

## Ảnh hưởng và bằng chứng tái sử dụng

G02 cho routing Caddy/Vite và login cùng origin. G03 cho Bootstrap, cookie/CSRF, expected account, account cache và phản hồi đến muộn. G04 cho lookup cùng List/Retrieve, cấu trúc JSON và số dạng chuỗi. G05 cho quyền hiệu lực và kho bị thu hồi. G10 ghi provenance và giới hạn. Demo regression chạy lại vì sửa shell/session và editor dùng chung.

Backend tham chiếu và qualification publish dùng merge `a4e97dcfbf9cece6e669bac209683628fe7c45a2`, có Main CI PASS. Evidence backend tại `1940a1e12ce4689be72039897e8f76838dc3e082` vẫn được dùng cho phần kiểm tra contract backend trước khi có client. [MW-BE-01](MW-BE-01.md).

## Kiểm chứng ngày 2026-12-12

Windows 10.0.26300, Node 24.23.0, npm 11.21.3, Vite 8.4.2, Caddy 2.11.2, Playwright 1.66.0 và Chromium headless 160.0.8195.19. Dùng LocalDB 15.0.4382.1 hiện có với cơ sở dữ liệu tổng hợp riêng `MyWhmsMobileB_Trial`. Fixture gồm hai tài khoản thường được cấp riêng hai kho, khách hàng tổng hợp, sản phẩm vật lý và phi vật lý, và đơn thử có ID lớn hơn giới hạn số nguyên an toàn của JavaScript. Tài khoản quản trị chỉ dùng chuẩn bị fixture và thu hồi quyền kho.

| Đối tượng | Định danh |
|---|---|
| Client chạy Caddy dev, suite unit và Chromium demo | `35cb1982e530d03355a4ab14e78e5a9ac8becd01` |
| Client chạy Chromium live fixture, typecheck/lint và hai static build | `823f8b91e277e286148cbc8fdc5a7c8670778e65`. Delta chỉ sửa assertion browser fixture để chịu được request bị hủy khi observer được tạo lại. |
| Backend đang chạy tại cổng 5181 | Qualification publish của `a4e97dcfbf9cece6e669bac209683628fe7c45a2`. Publish manifest SHA-256 `1b96a61cafd1b8310adf7b1bc9db624d69fb0d25b135fbd986b5f9fdb3fbc3fe`, DLL SHA-256 `b2c9b5c840043d8dcd33020501f9aa75a1eab29e41b6c0638a98eef8b7418825`. |
| Frontend lockfile SHA-256 | `b0d96fdf3a8187359a064981ff7895403bd58599b0f3d4dfc49875eff68eac44` |
| Build manifest SHA-256 | Live `d0875392add9e345fe32ee6c7ea96938477918703c09b83e1dfe16767ac3ea6f`, demo `4c6421e119366b7dbd23f88b5509d4380d8d9a15b7a173f75c88caa928ac8e52`. Cả hai manifest ghi checkout sạch. |

| Kiểm tra | Kết quả |
|---|---|
| G02, Caddy dev | LOCAL_VERIFIED. `caddy validate` PASS. Kiểm tra HTTP 8080 và HTTPS 8443 trên loopback: redirect `/m` giữ query, asset thiếu 404, module đăng nhập MVC tải được, API version không tồn tại trả 404 và Bootstrap anonymous trả JSON 401. Backend dừng trả 502 qua Caddy. Chromium 390×844 đăng nhập MVC rồi quay lại đúng deep link và kết nối được WebSocket HMR cùng origin. |
| G03, phiên và cache | LOCAL_VERIFIED trong phạm vi thử. Backend nhận forwarded HTTPS và cấp cookie auth/CSRF có cờ `Secure`. POST đọc dùng CSRF hiện hành và expected-account. Backend trả 409 khi account lệch và 400 khi CSRF bị từ chối. Với ticket hết hạn theo đồng hồ fixture, tài khoản sai bị từ chối và tài khoản gốc khôi phục được nội dung xem trước. Đổi account qua MVC ở tab khác che nội dung cũ. Schema version 2 được tiêm vào response để xác nhận UI khóa. Chromium live fixture giữ phản hồi List cũ tới sau khi account mới hiển thị và xác nhận dữ liệu cũ vắng mặt. |
| G04, đọc và precision | LOCAL_VERIFIED cho Sales List/Retrieve và Customer/Product lookup. Search danh sách và popup dùng dữ liệu tổng hợp thật. Product List loại sản phẩm phi vật lý. Deep link giữ nguyên ID lớn, số lượng `0.125000`, giá `9999999999999.999999` và tổng Draft hiển thị **Chưa chốt**. Unit fixture kiểm tra projection, Skip/Take, schema, lỗi và chuỗi giá. |
| G05, kho và quyền | LOCAL_VERIFIED trong phạm vi thử. Kho ngoài grant vắng mặt và gọi trực tiếp Retrieve trả `DocumentUnavailable`. Thu hồi grant của kho đang chọn làm màn xem trước khóa dữ liệu. Không thấy POST Create/Update từ SPA. |
| Regression và build | Typecheck/lint PASS, 28/28 unit, 14/14 Chromium demo và 1/1 Chromium live fixture. `npm run build` và `npm run build:demo` đều thành công. Vite cảnh báo bundle chính khoảng 522 kB sau minify ở cả hai mode. |

Backend publish mới được dùng vì hai workspace có sẵn trỏ tới release trước MW-BE-01. Workspace cũ và dữ liệu thử được giữ nguyên. Caddy HTTPS dùng CA nội bộ, browser automation cho phép chứng chỉ thử nghiệm. Kiểm tra này xác nhận forwarded scheme và hành vi cookie tại laptop. Tin cậy CA trên thiết bị, điện thoại thật, Caddy phục vụ static artifact, rollout và rollback còn `NOT_VERIFIED`. Ghi Draft thật, quyền Sales cho người dùng thật và Owner acceptance chưa thuộc bằng chứng trên. CI của PR được theo dõi qua checks của PR.
