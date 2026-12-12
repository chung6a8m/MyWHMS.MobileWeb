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

## Kiểm chứng lại sau review vòng 1

**F03-01.** Chi tiết đơn live lấy kho, khách hàng, ngày, dòng hàng, trạng thái và tổng tiền từ cùng DTO Retrieve. Bài kiểm thử Chromium giữ phản hồi mới trong lúc UI hiển thị dữ liệu cache của cùng ID. Trên HEAD được review `478364237487c700f119e1931434090a8c5d8b32` khi gắn bài test mới, trạng thái và tổng tiền đã đổi nhưng kho vẫn cũ, khiến test FAIL. Test PASS sau khi tách màn chỉ xem khỏi form RHF. [Bài kiểm thử](../../tests/browser/mobile-live.spec.ts) · [Màn chỉ xem](../../src/features/sales/SalesOrderView.tsx).

**F03-02.** Chạy lại luồng đọc qua Vite/Caddy trên client sạch `cab23398b33f09194d0f4473c4aa2977def4c4f1` và artifact backend `a4e97dcfbf9cece6e669bac209683628fe7c45a2` đã ghi ở trên. Fixture kiểm tra SHA-256 DLL backend đang nạp so với publish manifest. 14/14 ca PASS, có expected/observed theo từng ca. JSON chỉ chứa trường đã chọn từ response và các quan sát UI tổng hợp. SHA-256 của JSON là `cb7c555acb3702acaf144f08c3cf26af9cf8587912a6a5f52a5e34a28d87156f`. [Kết quả gốc đã loại dữ liệu nhạy cảm](evidence/mw-01b-review-runtime.json) · [Lệnh chạy lại và các bước kiểm tra](../../tests/integration/mw-01b/README.md).

| Ca bổ sung | Thao tác và kết quả |
|---|---|
| `MW01B-G03-INACTIVE` | Vô hiệu hóa tài khoản thử qua endpoint quản trị, kiểm tra lại phiên trong tab đã đăng nhập. Bootstrap trả 401, header `AccountInactive` và JSON `NotLoggedIn`. UI báo tài khoản bị vô hiệu hóa và che màn được bảo vệ. |
| `MW01B-G03-OFFLINE` | Đặt Chromium offline rồi kích hoạt lần kiểm tra phiên. Fetch Bootstrap báo `net::ERR_INTERNET_DISCONNECTED`. UI báo chưa kết nối, che nội dung và phục hồi phần xem trước của cùng tài khoản khi online lại. |
| `MW01B-G05-CATALOG-REVOKED` | Thu hồi `MasterData:Read` và giữ quyền đọc đơn. Bootstrap 200 vẫn cho đọc đơn, Customer/Product List trả 400 `AccessDenied`, và UI che dữ liệu danh mục đã chọn. Sau khi cấp lại quyền, phần xem trước được phục hồi. |
| `MW01B-G05-SALES-REVOKED` | Thu hồi `Warehouse:View` và giữ quyền đọc danh mục. Bootstrap 200 trả khả năng đọc đơn bằng false, SalesOrder/List trả 400 `AccessDenied`, và UI khóa màn được bảo vệ. Sau khi cấp lại quyền, phần xem trước được phục hồi. |

Cùng candidate chạy typecheck, lint, 28/28 unit, 14/14 Chromium demo, 2/2 Chromium live fixture, build live và build demo. Manifest build SHA-256 lần này là `a0892e61d54bdb5957a998ebe26e794988f4be6aa5178a72eb24e684128d8353` (live) và `9239dddb069ca22a29774663198e17b0436c99d24af926492f899382f68f0884` (demo). Caddy trả 502 với body ngoài SPA khi dừng host. Bằng chứng vòng đầu giữ nguyên các SHA và giới hạn ở trên. Giới hạn HTTPS và thiết bị của profile dev tiếp tục áp dụng.

## Closeout — 2026-12-12

**MW-01B: OWNER_ACCEPTED / CLOSED**, giới hạn ở live read integration và Caddy dev trên laptop với dữ liệu tổng hợp. Owner phê duyệt merge [PR #3](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/3) tại HEAD chính xác `6d995a953af72ad0f492167edc937fddecdb1fd0` và closeout trong phạm vi đã triển khai. [Owner acceptance](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/3#issuecomment-7649513474) · [Review vòng 1](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/3#pullrequestreview-6312193333) · [Review vòng 2](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/3#pullrequestreview-6312254582).

F03-01 (màn chỉ xem dùng DTO Retrieve hiện hành) và F03-02 (evidence theo ca và runner tái thực thi) **VERIFIED FIXED**. Không còn finding chặn merge trong phạm vi review. Reviewer kiểm tra source, raw CI logs, runner, kết quả từng ca và tính lại SHA-256 JSON evidence khớp `cb7c555acb3702acaf144f08c3cf26af9cf8587912a6a5f52a5e34a28d87156f`; không trực tiếp chạy lại laptop hoặc tự tính lại hash publish/build backend. Ca inactive xác nhận phân loại phản hồi backend và màn khóa trên tab đã xác thực nhưng đã bị khóa bởi ca trước; chưa kiểm chứng riêng chuyển tiếp ready-to-inactive.

| Bằng chứng / mốc | SHA thực tế | Kết quả và nguồn |
|---|---|---|
| Backend qualification / Main CI | `a4e97dcfbf9cece6e669bac209683628fe7c45a2` | 2/2 workflows PASS: [G-VENDOR](https://github.com/chung6a8m/MyWHMS/actions/runs/48954532436), [foundation](https://github.com/chung6a8m/MyWHMS/actions/runs/48954532473). Giữ provenance publish và backend trial gốc ở [MW-BE-01](MW-BE-01.md). |
| Client Caddy dev, unit và demo ban đầu | `35cb1982e530d03355a4ab14e78e5a9ac8becd01` | LOCAL_VERIFIED theo phạm vi và artifact ở phần trên. |
| Client fixture, typecheck/lint và build ban đầu | `823f8b91e277e286148cbc8fdc5a7c8670778e65` | LOCAL_VERIFIED theo hồ sơ gốc; không gán lại SHA. |
| Client runtime sau review fixes | `cab23398b33f09194d0f4473c4aa2977def4c4f1` | 14/14 runtime cases trên laptop; 28/28 unit, 14/14 Chromium demo, 2/2 Chromium live fixture và hai build theo hồ sơ local. [JSON evidence](evidence/mw-01b-review-runtime.json) · [Runner](../../tests/integration/mw-01b/README.md). |
| Reviewed / Owner-approved PR HEAD | `6d995a953af72ad0f492167edc937fddecdb1fd0` | Review vòng 2; delta từ cab23398 chỉ receipt, JSON evidence và README runner. Reuse local evidence giữ SHA và profile gốc. |
| PR CI — synthetic merge | `900da6ecb19e261923be7b20169d68db71ab544d` | [Run 48959269621](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48959269621), validate PASS; 28/28 unit, 14/14 Chromium demo, 2/2 Chromium live fixture, npm ci/typecheck/lint/hai build PASS. Base `b6786c0eef05fdd1a08cbb666c42957c29374a5a`. |
| Merge commit / Main CI | `97726cfeeb664db36c646642a3e54daa24329889` | [Run 48960374995](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48960374995), validate PASS; raw logs xác nhận checkout đúng SHA, 28/28 unit, 14/14 Chromium demo, 2/2 Chromium live fixture, npm ci/typecheck/lint/hai build PASS. |

So sánh final PR HEAD với merge commit: không có file delta. Commit closeout kế tiếp chỉ đồng bộ Markdown, không đổi runtime, toolchain, fixture, runner hoặc tests. Evidence trên giữ SHA thực tế của từng lần chạy; không gán runtime PASS sang commit tài liệu.

**Phạm vi chấp nhận:** local Caddy dev HTTP/HTTPS loopback, MVC login return, bootstrap mobile-v1, CSRF/expected-account, đọc danh sách/chi tiết và tra cứu, precision dạng chuỗi, khóa phiên/quyền và phân vùng input preview theo account trong trang còn sống. Không có Create/Update từ SPA trong journey kiểm chứng. G02/G03/G04/G05/G10 chỉ nghiệm thu phần áp dụng của increment, không chuyển toàn bộ gate tích hợp thành PASS. Static Caddy artifact, rollback, CA trust trên thiết bị, Android/iOS thật, chính sách quyền Sales thật và production readiness còn NOT_VERIFIED. Schema mismatch là response được tiêm trong test, không phải nâng phiên bản backend thật. Ghi Draft thật, revision conflict, mất ACK sau dispatch và stop/reopen dữ liệu đã lưu thuộc MW-01C/MW-01D.

**Tiếp theo:** MW-01C — lưu Draft thật và phục hồi, lập impact plan và PR riêng; giữ nguyên dữ liệu thử và evidence đã nghiệm thu. [Roadmap](../roadmap/ROADMAP.md).
