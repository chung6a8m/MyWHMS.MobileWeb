# Triển khai độc lập, cùng origin

MW-01B cung cấp profile Caddy dev. MW-01D bổ sung profile Caddy tĩnh và quy trình phát hành, rollback cho trial trên laptop. Quyết định repo/build/deploy riêng và Caddy cùng origin được ghi trong [Owner decisions](../decisions/OWNER_DECISIONS.md).

## 1. Phân phối request

Origin công khai là một bộ **scheme + hostname + port**. SPA gọi URL gốc tương đối như `/Services/...`, không gọi trực tiếp cổng backend hoặc nối API vào `/m/`.

| Request trình duyệt | Nơi xử lý | Quy tắc |
|---|---|---|
| `/m` | Caddy | Redirect tới `/m/`, giữ query nếu có |
| `/m/assets/*` | Static asset store của mobile | File có tên chứa hash; thiếu file trả 404 |
| `/m/` và deep link mobile | Mobile `index.html` | Chỉ fallback cho navigation GET/HEAD nhận HTML |
| `/Services/*`, `/Account/*` | MyWHMS | Giữ nguyên đường dẫn, phương thức, body, status và session headers |
| Các đường dẫn còn lại | MyWHMS MVC | Bao gồm login CSS/JS, `/esm/*`, `/DynamicData/*`, `/DynJS.axd` và upload được backend kiểm soát |

Vite production `base: '/m/'`; TanStack Router `basepath: '/m'`. Không ghi hai prefix vào route definitions hoặc URL API. Caddy `handle_path` bỏ prefix; chỉ dùng nó ở nhánh phục vụ file mobile. Nhánh backend sử dụng `handle`/`reverse_proxy` giữ path. (S1–S3)

Static shell có thể tải khi chưa đăng nhập; dữ liệu nghiệp vụ chỉ tải sau bootstrap/account binding. Không copy cookie, secret hay dữ liệu doanh nghiệp vào artifact.

## 2. Chạy Caddy trial trên laptop

Dùng Node **24.23.0**, npm **11.21.3** và Caddy **2.11.2**. Kiểm tra SHA-512 của gói Caddy theo checksum release trước khi giải nén. Khởi động MyWHMS từ bản publish đã qualification cho `mobile-v1`, với workspace trial hiện có và cổng loopback thực tế. Giữ lại workspace khi dừng host. [Caddy v2.11.2](https://github.com/caddyserver/caddy/releases/tag/v2.11.2) · [Chạy lại kiểm chứng MW-01D](../../tests/integration/mw-01d/README.md).

Từ checkout sạch chạy `npm run build`, hoặc tải artifact live do CI tạo. Thay đường dẫn và cổng trong ví dụ bằng giá trị thực tế. Dùng thư mục trial nằm ngoài artifact, trên cùng ổ đĩa cục bộ cho `current`, `releases` và `shared`.

```powershell
$mobileTrial = '.local/mobile-trial'
$backendPublish = 'C:/path/to/release/published'
$backendManifest = 'C:/path/to/release/publish-provenance.json'
$backendPort = 5181
$caddy = 'C:/path/to/caddy.exe'
npm run trial -- activate dist $mobileTrial $backendPublish $backendManifest
npm run trial -- serve $caddy $mobileTrial http://127.0.0.1:8080 $backendPort $backendPublish $backendManifest
```

Mở [http://127.0.0.1:8080/m/](http://127.0.0.1:8080/m/). `serve` đối chiếu HTML active với bản đã stage rồi kiểm tra lại các file publish đã chọn. Launcher kiểm tra phiên bản Caddy, chạy `validate`, rồi chạy Caddy foreground. Dừng Caddy bằng Ctrl+C trong terminal đó, sau đó dừng MyWHMS bằng cơ chế của host. Chạy lại cả hai với cùng thư mục trial, workspace và LocalDB để mở Draft đã lưu. Vite không tham gia profile này.

### Đối chiếu tiến trình MyWHMS đang dùng

Launcher xác minh file trên đĩa. Người vận hành đối chiếu thư mục đã xác minh với tiến trình giữ cổng MyWHMS trước mỗi lần activate, rollback hoặc mở lại Caddy. Lặp lại khi đổi backend. Bootstrap kiểm tra phiên bản API; SHA và checksum đến từ provenance của bản publish và đối chiếu tiến trình.

- Với trial manager MyWHMS, chạy `Get-DevStatus.ps1 -Workspace <workspace>` sau khi start. Dùng `Release` từ trạng thái `READY` để chọn cặp `runtime/<Release>/published` và `runtime/<Release>/publish-provenance.json` trong workspace. Đối chiếu `RuntimeCommit` với `head` trong manifest và lấy cổng từ `Url`. Xác nhận `Pid` đúng `OwningProcess` của `Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $backendPort -State Listen`. Ghi release ID, PID, revision và các checksum launcher in ra. [Get-DevStatus tại SHA backend đã thử](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/scripts/dev/Get-DevStatus.ps1).
- Với host chạy trực tiếp, dùng đường dẫn tuyệt đối tới `MyWHMS.Web.dll` trong thư mục publish được chọn. Lấy `OwningProcess` ở cổng loopback và đối chiếu đối số DLL của PID đó với đường dẫn đã dùng khi khởi động. Xem đối số cục bộ nếu cần, chỉ ghi PID, đường dẫn DLL và checksum vào receipt. Sau khi reopen, dùng PID mới và cùng workspace/LocalDB. [Đối chiếu PID theo kết nối trên Windows](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netstat).

Thay origin bằng `https://127.0.0.1:8443` để thử TLS loopback, với forwarded headers được bật trên backend và proxy loopback được tin cậy. Caddy không tự cài CA. Thử riêng với browser tin CA nội bộ để kiểm chứng trust. `serve` giới hạn ở loopback; ca thiết bị cần origin LAN HTTPS có chủ đích theo [bước kiểm tra thiết bị](../../tests/integration/mw-01d/README.md#kiểm-tra-thiết-bị-thật).

[Caddyfile.trial](../../Caddyfile.trial) chỉ trả HTML cho `/m/index.html` hoặc navigation GET/HEAD nhận HTML trên route mobile không có phần tên file. `/m/assets/*` chỉ phục vụ JS/CSS đã fingerprint, thiếu file trả 404 và không nhận cache immutable. Các path bên ngoài `/m/` đi tới MyWHMS. `current` chỉ chứa HTML hoạt động. Công cụ build từ chối thêm public file hoặc sourcemap vào schema artifact hiện tại. Khi bổ sung loại asset, cập nhật matcher và test cùng lúc. (S4–S5)

## 3. HTTPS, cookie và đăng nhập

Backend baseline được khảo sát: **`4609ccafcf424718c17a11169769c552f1392ed1`**. `Startup` dùng cookie `.AspNetAuth`, header antiforgery `X-CSRF-TOKEN`; `SessionStatus(refreshToken=true, ...)` phát `CSRF-TOKEN` với `Secure = Request.IsHttps`. Middleware forwarded headers chỉ chạy khi `UseForwardedHeaders` bằng chuỗi `True`. Vì vậy TLS kết thúc ở Caddy cần backend nhận đúng scheme và chỉ tin proxy đã khai báo. (B1–B2)

Trong bước tích hợp phải kiểm chứng:

- Cookie authentication và antiforgery có Path/Domain/Secure/SameSite phù hợp origin; không sửa cookie ở proxy để che lỗi cấu hình.
- Backend biết origin công khai; không redirect về cổng nội bộ, không lặp HTTPS redirect.
- Đăng nhập qua `/Account/Login?returnUrl=%2Fm%2F` và quay lại mobile. Login hiện tại có xử lý return URL qua `getReturnUrl`; đường về mobile vẫn cần thử thực tế. Chỉ chấp nhận return path nội bộ đã kiểm tra. (B3)
- Token được lấy bằng contract bootstrap/session, không giả định tải `index.html` tĩnh sẽ tạo antiforgery token. Response account/bootstrap là `no-store`; proxy không cache API có cookie.
- Mọi lỗi API giữ status/body/header gốc, đặc biệt `X-MyWHMS-Session-Error`. Không trả `index.html` khi backend 401/403/409/5xx. Chi tiết tại [API contract](API_CONTRACT.md) và [session](SESSION_AND_DRAFTS.md).

Giữ một origin chính thức trong mỗi profile; không trộn `localhost`, `127.0.0.1` và tên LAN giữa login/API. Khi thử bằng điện thoại, `localhost` là điện thoại: cần tên/IP laptop truy cập được và chứng chỉ được thiết bị tin cậy nếu dùng HTTPS.

## 4. Hai profile dev trên laptop

**Profile tích hợp chuẩn:** browser → Caddy → Vite cho `/m/*`, MyWHMS cho phần còn lại. Dùng `handle /m/*` để proxy sang Vite và **giữ** `/m`; Vite/Router cùng base như bản build. Caddy phải chuyển tiếp WebSocket HMR; cấu hình endpoint WebSocket theo đúng Vite được pin. Pin cổng bằng `strictPort`, bind loopback theo mặc định; chỉ mở profile LAN có chủ đích khi thử điện thoại. (S6)

### Khởi động MW-01B trên Windows

1. Chọn artifact MyWHMS có `mobile-v1` và đối chiếu SHA trong manifest với [MW-01B](../acceptance/MW-01B.md). Nếu dùng workspace trial hiện hữu, đọc SHA trong manifest release được chọn trước khi chạy `Start-Dev.ps1 -Workspace <existing-workspace> -NoBrowser`. Giữ nguyên dữ liệu workspace.
2. Khi MyWHMS đã nghe ở cổng loopback, chạy `npm run dev` từ repo MobileWeb. Vite dùng `127.0.0.1:5173` theo mặc định.
3. Dùng Caddy **2.11.2**, đối chiếu SHA-512 của gói tải với checksum release. Thay cổng ví dụ bằng cổng thực tế của backend. [Caddy v2.11.2](https://github.com/caddyserver/caddy/releases/tag/v2.11.2).

```powershell
$env:MW_DEV_BACKEND_PORT = '5000'
caddy validate --config Caddyfile.dev --adapter caddyfile
caddy run --config Caddyfile.dev --adapter caddyfile
```

Mở [http://127.0.0.1:8080/m/](http://127.0.0.1:8080/m/). [Caddyfile.dev](../../Caddyfile.dev) giữ nguyên path khi proxy tới Vite và backend. Vite chuyển `/m` tới `/m/`, giữ query string, và phục vụ deep link trong nhánh mobile. WebSocket HMR đi qua origin đang mở. Đặt `MW_DEV_VITE_PORT` tương ứng nếu chạy `npm run dev -- --port <port>`. Dừng các tiến trình dev từ từng terminal bằng Ctrl+C.

Thử HTTPS loopback bằng `$env:MW_DEV_ORIGIN = 'https://127.0.0.1:8443'` trước khi validate và chạy Caddy. Profile dev bind loopback và tắt cài CA tự động. Cấu hình browser thử nghiệm tin CA nội bộ của Caddy theo chủ đích. Bên MyWHMS, bật `UseForwardedHeaders=True` qua cấu hình host hỗ trợ và tin hop loopback thực tế. Từ cùng origin HTTPS, kiểm tra login MVC, URL trở về `/m/`, CSRF và cờ `Secure` của cookie. (S5–S6, B1)

**Profile Vite trực tiếp tùy chọn:** chỉ nghiệm thu khi proxy đủ login/API/assets, cookie và return URL. Không mặc định ghép `base: '/m/'` với proxy `/Services` là đã hoạt động: tài liệu Vite yêu cầu chú ý prefix proxy khi dùng base không tương đối. Có thể dùng profile root `/` riêng cho phát triển nhanh, nhưng kết quả đó không thay thế bằng chứng `/m/` với Caddy. Không dùng `allowedHosts: true` hay `cors: true` để xử lý sai routing. (S6)

Backend `Start-Dev.ps1` hiện chỉ có `-Workspace`/`-NoBrowser`; nó chạy **published release đã chọn**, không tự chạy C# vừa sửa. Trial hiện dùng HTTP loopback và loại các biến môi trường kế thừa, trong đó có `UseForwardedHeaders`. Một profile HTTPS qua Caddy cần cấu hình source host hoặc bổ sung cơ chế cấu hình trial có kiểm soát; không hứa thêm env var tùy ý sẽ có tác dụng. Không sửa trực tiếp release đã có provenance. (B4)

Có thể dùng HTTP loopback để thử chức năng với trial hiện tại; kết quả phải ghi rõ **không kiểm chứng HTTPS/secure-cookie**. Không hạ bảo vệ của profile HTTPS để làm thử nghiệm qua. Bản trial tĩnh dùng Caddy + `dist`, có thể dừng Vite. Không bắt buộc Docker/WSL hoặc dịch vụ Node production. Workflow giữ cache/dependency hữu ích và một coordinator cho build nặng. (B5)

## 5. Artifact, cập nhật và rollback

Build CI lưu artifact `mywhms-mobile-<sha>` gồm `index.html`, `assets/` và `manifest.json`. Manifest ghi client commit, trạng thái checkout, lockfile, toolchain, build ID, base path, SHA-256 từng file và backend revision đích với hợp đồng `mobile-v1`. Cặp backend/artifact đã chạy được xác nhận riêng trong receipt. Giá trị `VITE_*` được coi là công khai.

`activate` kiểm tra chế độ live, checkout sạch, layout, từng checksum frontend và build ID. Cả `activate` lẫn `serve` đòi provenance backend schema 2 với revision đích và inventory các file publish. Launcher tính lại SHA-256 của `MyWHMS.Web.dll`, `MyWHMS.Web.deps.json` và `MyWHMS.Web.runtimeconfig.json` từ thư mục backend được chọn. Dùng manifest đáng tin cậy từ quy trình qualification của MyWHMS để xác minh bộ file runtime này. [Nguồn schema provenance](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/scripts/build/QualificationProvenance.ps1).

Sau khi qua kiểm tra, `activate` lưu release tại `releases/<buildId>` rồi thêm các bundle vào `shared/assets`. Nếu trùng tên khác bytes, lệnh dừng trước khi đổi HTML. NTFS cục bộ đã kiểm chứng hard link chỉ thêm file và rename cùng thư mục để thay `current/index.html` bằng file đã chuẩn bị. Có thể chạy lại cùng lệnh nếu bộ đọc hoặc trình quét khóa file đúng lúc đổi release. Caddy giữ nguyên tiến trình trong lúc chuyển.

Trong trial, giữ mọi release đã stage và toàn bộ assets phục vụ tab cũ đến khi kết thúc trial. `manifest.json` trong từng release ghi danh sách file đã giữ. Thao tác sau kích hoạt lại release trước sau khi đối chiếu provenance của backend đang dùng.

```powershell
npm run trial -- activate "$mobileTrial/releases/<buildId-truoc>" $mobileTrial $backendPublish $backendManifest
```

HTML có `Cache-Control: no-store`. Tab đang mở kiểm tra build ID khi trở lại foreground và mỗi phút khi đang hiển thị. Khi build đổi, banner nhắc hoàn tất đơn trước khi tải lại trang thủ công. Nếu chunk mất, router hiển thị lỗi và giữ nguyên document. Mẫu hiện tại không dùng service worker.

## 6. Bằng chứng cần có ở MW-01D

Routing matrix gồm `/m`, query/redirect, deep link/reload, JS/CSS thật, asset thiếu, login assets, API 401/403/409 và backend ngừng hoạt động. WebSocket HMR áp dụng cho profile dev. Kiểm chứng phát hành tải lazy chunk cũ sau khi chuyển release, rollback rồi mở lại route và giữ bản đang nhập trong tab. [Bằng chứng dev MW-01B](../acceptance/MW-01B.md) · [Hồ sơ trial MW-01D](../acceptance/MW-01D.md).

## Nguồn

- [S1: Caddy handle_path](https://caddyserver.com/docs/caddyfile/directives/handle_path).
- [S2: Vite base](https://vite.dev/config/shared-options#base).
- [S3: TanStack Router basepath](https://tanstack.com/router/latest/docs/api/router/RouterOptionsType#basepath-property).
- [S4: Caddy SPA patterns](https://caddyserver.com/docs/caddyfile/patterns#single-page-apps-spas).
- [S5: Caddy file_server](https://caddyserver.com/docs/caddyfile/directives/file_server), [reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).
- [S6: Vite server/proxy/WebSocket](https://vite.dev/config/server-options).
- [B1: Startup](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Initialization/Startup.cs).
- [B2: SessionStatus](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Membership/Account/AccountPage.Session.cs).
- [B3: LoginPage](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Membership/Account/Login/LoginPage.tsx).
- [B4: Start-Dev](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/scripts/dev/Start-Dev.ps1), [DevRuntime](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/scripts/dev/DevRuntime.ps1).
- [B5: Laptop workflow](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/engineering/LAPTOP_WORKFLOW.md).
