# MW-01D — Caddy trial, release và mở lại Draft

**IMPLEMENTED / LOCAL_VERIFIED** cho Caddy tĩnh trên Windows loopback và dữ liệu tổng hợp. Kiểm chứng thiết bị thật, trust của chứng chỉ trên thiết bị, target host, Owner acceptance và quyền Production Sales còn **NOT_VERIFIED**. [Roadmap](../roadmap/ROADMAP.md) · [Hướng dẫn vận hành trial](../engineering/DEPLOYMENT.md#2-chạy-caddy-trial-trên-laptop) · [Runner](../../tests/integration/mw-01d/README.md).

## Phạm vi kiểm chứng

Caddy tĩnh, build và route loading ảnh hưởng G01/G02/G08/G09. Smoke G03/G04/G06/G07 trên artifact kiểm tra MyWHMS cùng origin, dữ liệu chính xác và input trong tab. Quyền ở G05 dùng hợp đồng đã nghiệm thu và một tài khoản thường có scope kho. G10 giữ riêng cặp artifact, backend, kiểm chứng browser fixture và CI. [Ma trận nghiệm thu](ACCEPTANCE_MATRIX.md).

Tái sử dụng bản publish và LocalDB từ MW-01B/C sau khi đối chiếu hợp đồng `mobile-v1` tại SHA merge backend. Dùng bằng chứng HMR từ MW-01B, client `cab23398b33f09194d0f4473c4aa2977def4c4f1`. Các ca tài khoản/quyền và save outcome sâu giữ bằng chứng tích hợp MW-01C tại `fe62e5cf354cf166de5f8c5ea47499f6dcfcfdb1`, và hồi quy fixture tại `039299300b7d98d3a1efaf34be95154f5262340b`. Vòng MW-01D chọn smoke vì session, DTO, authorization và write adapter giữ nguyên. [MW-01B](MW-01B.md#closeout--2026-12-12) · [MW-01C](MW-01C.md#closeout--2026-12-12).

## Lần chạy Caddy tĩnh ngày 2026-12-12

Windows 10.0.26300 trên NTFS, Node 24.23.0, npm 11.21.3, Vite 8.4.2, Caddy 2.11.2, .NET runtime 10.0.16, LocalDB 15.0.4382.1 và Chromium 160.0.8195.19. Caddy serve trực tiếp artifact, với HTTP loopback 18080 và HTTPS loopback 18443. Playwright bỏ qua lỗi tin cậy CA thử. MyWHMS chạy trên 5181, nhận forwarded HTTPS và cấp cookie `Secure` qua origin HTTPS. Workspace `MyWhmsMobileB_Trial` dùng tài khoản thường và dữ liệu tổng hợp. Fixture dùng admin để chuẩn bị danh mục, quyền và grant kho.

| Artifact | Client SHA | Build ID | SHA-256 manifest |
|---|---|---|---|
| A | `f8f220d42c260189eb67a5a3426d00a84d4df643` | `3825d5c272ec4628920bc5969c8c75f53a81008f3b49669fe25145ebf7ee90ec` | `30b17d81934648c5f566739930fa7d8c3d75a8a8ad216c520e6b10bd2097c36a` |
| B | `0c5f37ec93b746544ee7936a80098ddc4de8fdd0` | `fa7da682873e52641016dad6dfd81e79752e09bfbc1f7bf0b20e5594f1527e75` | `da066abd2551b70cd27a356bc3341cabf23d51d4e7f00cef956720f5fedf7cd6` |

Backend publish cho cả hai artifact có revision `a4e97dcfbf9cece6e669bac209683628fe7c45a2`, DLL SHA-256 `b2c9b5c840043d8dcd33020501f9aa75a1eab29e41b6c0638a98eef8b7418825`, publish manifest SHA-256 `1b96a61cafd1b8310adf7b1bc9db624d69fb0d25b135fbd986b5f9fdb3fbc3fe`. Lockfile SHA-256 `b0d96fdf3a8187359a064981ff7895403bd58599b0f3d4dfc49875eff68eac44`. Lần chạy này gọi Caddy trực tiếp và đọc hash DLL từ thư mục runtime. Bằng chứng lệnh public `serve` và assembly do tiến trình nạp nằm ở lượt kiểm chứng sau review.

**12/12 ca PASS.** [JSON kết quả](evidence/mw-01d-runtime.json), SHA-256 `fac4bf4b79c5f21da9bb5b29836c717749264811ed225f840168031f96eef437`.

| Ca | Quan sát |
|---|---|
| `MW01D-ROUTING-HTTP` và `MW01D-ROUTING-HTTPS` | `caddy validate` PASS. `/m` trả 308 và giữ nguyên query. Deep link GET/HEAD nhận HTML. GET lấy dữ liệu và POST vào route mobile trả 404. JS/CSS đúng checksum và có `immutable`. File thiếu, manifest và API phiên bản thiếu trả 404. Bootstrap vô danh trả JSON 401. Module đăng nhập MVC tải được. CSRF có `Secure` với HTTPS. |
| `MW01D-PROXY-403` | Caddy giữ status 403, JSON và header lỗi phiên từ upstream HTTP giả lập. |
| `MW01D-SESSION` | Native login trở lại `/m/sales/orders/new`. Auth và CSRF có `Secure` sau Bootstrap. Sai expected-account trả JSON 409 `AccountChanged`. |
| `MW01D-WRITE` | Release A tạo rồi cập nhật đơn `9007199254741014` tới revision `"2"`. Hai `LineId`, số lượng và đơn giá lớn giữ dạng chuỗi trong Retrieve. |
| `MW01D-REJECT-ARTIFACT` | Sai backend revision, checksum HTML sai và tên asset đã có với bytes khác đều bị từ chối. HTML active cũ phục vụ đúng sau từng lần từ chối. |
| `MW01D-RELEASE-ROLLBACK` | Một tab A chưa tải chunk tạo đơn nhận đúng chunk sau khi kích hoạt B. Tab có số lượng chưa lưu `3,250001` hiện nhắc cập nhật và giữ input qua đổi release/rollback. Tải mới route chi tiết nhận đúng bản active. Trong lúc đổi không có document navigation hay mutation tự phát. |
| `MW01D-CONTRACT-MISMATCH` | Playwright thay phiên bản trong response Bootstrap từ backend thật. Release B khóa editor và phát sinh 0 write. |
| `MW-PERSIST-01` | Dừng app host, Bootstrap trả 502 trong khi HTML tĩnh còn phục vụ. Dừng Caddy, mở lại Caddy và MyWHMS bằng PID mới, giữ workspace/LocalDB và không reseed. Đăng nhập mới, mở deep link và Retrieve của revision `"2"` khớp toàn bộ dữ liệu đã lưu. |
| `MW01D-CANDIDATE-WRITE` | Release B cập nhật đơn trên backend đã mở lại tới revision `"3"`, Retrieve trả số lượng `"4.000001"`. |
| `MW01D-CHROMIUM-VIEWPORTS` | Chromium mô phỏng 360 và 390 CSS px mở popup bằng bàn phím, focus ô tìm, dùng Back, focus trở về nút và không cuộn ngang trang. |
| `MW01D-MISSING-CHUNK` | Chặn một lazy chunk của B bằng 404 trong Playwright. Route báo lỗi và phát sinh 0 request tải lại document. |

## Kiểm chứng sau review vòng 1

**F05-01.** Tại HEAD được review `29b300be02f679b9e4cc6f6b09182128e9903b84`, manifest thiếu inventory với đúng `head` vẫn kích hoạt được. Bản sửa buộc `activate`, rollback và `serve` nhận thư mục publish cùng manifest schema 2. Launcher kiểm tra revision đích và SHA-256 của DLL, deps và runtimeconfig từ thư mục được chọn. Runner xác nhận từ chối provenance thiếu mục DLL hoặc bản publish sai checksum. HTML active cũ giữ đúng checksum sau từng lần activate bị từ chối. `serve` từ chối bản publish sai trước khi mở cổng. Hướng dẫn vận hành ghi các bước đối chiếu PID và publish khi dùng MyWHMS trial manager hoặc host trực tiếp. [Finding F05-01](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/5#issuecomment-7651359519) · [Đối chiếu tiến trình MyWHMS](../engineering/DEPLOYMENT.md#đối-chiếu-tiến-trình-mywhms-đang-dùng).

**F05-02.** Runner chạy đúng `npm run trial -- serve` trên HTTP/HTTPS loopback với thư mục trial có khoảng trắng. Managed host ban đầu báo `Assembly.Location` là `.local/mw-01b/fixture/runtime/MyWHMS.Web.dll`; hash khớp manifest và PID `17544` giữ cổng 5181. Sau khi dừng host, Bootstrap trả 502 trong khi HTML tĩnh còn phục vụ. Sau khi dừng `serve`, origin từ chối kết nối. Runner mở lại `serve` bằng PID mới, chạy `dotnet` với đường dẫn tuyệt đối của DLL đã xác minh và xác nhận PID mới `4732` giữ cổng 5181. Đăng nhập mới và Retrieve đúng toàn bộ Draft `9007199254741015`, revision `"2"`, trên cùng LocalDB. Fixture setup chỉ chạy trước lần khởi động đầu. [Finding F05-02](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/5#issuecomment-7651359519).

**8/8 ca đã chọn PASS** trên Windows loopback. Runner và launcher ở SHA `03406ff825ce86a6f7b2c0957445928754bd8355`. Backend revision, publish manifest, DLL hash và toolchain giữ theo bảng trên. Artifact A dùng lại build đã thử; artifact B mới có cùng bundle với B cũ, build ID và manifest riêng. Bằng chứng 12/12 của lần đầu giữ nguyên và bao gồm các ca ngoài lượt review, như 403 giả lập, version mismatch, viewport và missing chunk. [JSON sau review](evidence/mw-01d-review-runtime.json), SHA-256 `fcc92f103075b615fc5d16c75d655ebdac948c5b840ddaf6ac4d334bd8ea550d`.

| Artifact sau review | Client SHA | Build ID | SHA-256 manifest |
|---|---|---|---|
| A | `f8f220d42c260189eb67a5a3426d00a84d4df643` | `3825d5c272ec4628920bc5969c8c75f53a81008f3b49669fe25145ebf7ee90ec` | `30b17d81934648c5f566739930fa7d8c3d75a8a8ad216c520e6b10bd2097c36a` |
| B | `03406ff825ce86a6f7b2c0957445928754bd8355` | `91364695fbdf9e6a1e71a764f451e777b0c30d64e26bfcdebcbf97e7ef1d6a63` | `a5d4a6c7e62d1e510369fe46fdcf049a611be2b2d264880b5bbbba358ec80ee9` |

## Build và hồi quy

Trên SHA release B, typecheck, lint, 37/37 unit và cả hai build PASS. Hai suite qua Vite PASS, gồm 14/14 Chromium demo và 5/5 Chromium live HTTP fixture, trong khi checkout có chỉnh sửa tài liệu triển khai. Build demo SHA-256 manifest `57ddc8c32ce8e99ec2c47e5ef127410c4fe2de36357d136144042f8c6af0c111`. Vite cảnh báo bundle chính khoảng 527 kB sau minify.

PR CI/Main CI, Owner review và Owner acceptance được ghi theo SHA tương ứng sau khi có kết quả. Build CI tạo artifact của SHA mà CI checkout. Lần chạy Windows ở trên giữ nguyên SHA và build ID trong bảng.

## Còn chờ xác minh

- Android Chrome và iOS Safari thật chưa thử trong môi trường hiện tại. G08 giữ `NOT_VERIFIED` ở phần thiết bị thật, gồm keyboard hệ điều hành, safe area, xoay máy và chữ phóng to. [Các bước thử thiết bị](../../tests/integration/mw-01d/README.md#kiểm-tra-thiết-bị-thật).
- HTTPS loopback chứng minh forwarding, cookie `Secure` và hành vi session trong profile thử. Trust trên thiết bị và target host còn `NOT_VERIFIED`. HTTP loopback được ghi riêng và dùng cho routing smoke.
- Quy trình giữ asset của mọi release đã stage đến hết trial. G09 có bằng chứng phát hành và rollback nội bộ trên NTFS. Target-host readiness và production Sales authorization cần evidence riêng. [Owner decisions](../decisions/OWNER_DECISIONS.md).
