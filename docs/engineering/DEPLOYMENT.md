# Triển khai độc lập, cùng origin

Trạng thái: **DESIGNED / NOT_VERIFIED**. Đây là hợp đồng triển khai để hiện thực ở MW-01D; cấu hình dưới đây là ví dụ chưa chạy, không phải cấu hình production đã nghiệm thu. Quyết định repo/build/deploy riêng và Caddy cùng origin đã được Owner chốt trong [Owner decisions](../decisions/OWNER_DECISIONS.md).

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

## 2. Ví dụ phân luồng Caddy cho bản build

Domain, cổng và đường dẫn dưới đây đều là placeholder. Trước sử dụng phải kiểm tra bằng Caddy đã pin, dựng môi trường thử và chạy routing matrix. Chưa cung cấp file Caddy thực thi ở commit tài liệu này.

```caddyfile
whms.example.com {
    encode zstd gzip

    redir /m /m/?{query} 308

    handle_path /m/* {
        root * /srv/mywhms-mobile/current

        handle /assets/* {
            root * /srv/mywhms-mobile/shared
            header Cache-Control "public, max-age=31536000, immutable"
            file_server
        }

        @navigation {
            method GET HEAD
            header Accept *text/html*
            not path *.js *.css *.map *.json *.png *.jpg *.svg *.ico *.woff *.woff2 *.webmanifest
        }
        handle @navigation {
            header Cache-Control "no-cache"
            try_files {path} /index.html
            file_server
        }

        handle {
            header Cache-Control "no-cache"
            file_server
        }
    }

    handle {
        reverse_proxy 127.0.0.1:5000
    }
}
```

`current` chứa HTML/public files của bản đang chọn; `shared/assets` chứa file fingerprint từ các bản còn được hỗ trợ. Đầu vào build phải giữ mọi bundle/chunk bên trong `assets/`. Nếu thêm loại public asset, cập nhật matcher cùng test để request file thiếu không nhận HTML. Không bật directory browsing. Không cấu hình proxy retry cho các lệnh ghi. Cấu hình này áp dụng mẫu SPA/static/proxy trong tài liệu Caddy, bổ sung chính sách cache/retention của dự án. (S4–S5)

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

**Profile Vite trực tiếp tùy chọn:** chỉ nghiệm thu khi proxy đủ login/API/assets, cookie và return URL. Không mặc định ghép `base: '/m/'` với proxy `/Services` là đã hoạt động: tài liệu Vite yêu cầu chú ý prefix proxy khi dùng base không tương đối. Có thể dùng profile root `/` riêng cho phát triển nhanh, nhưng kết quả đó không thay thế bằng chứng `/m/` với Caddy. Không dùng `allowedHosts: true` hay `cors: true` để xử lý sai routing. (S6)

Backend `Start-Dev.ps1` hiện chỉ có `-Workspace`/`-NoBrowser`; nó chạy **published release đã chọn**, không tự chạy C# vừa sửa. Trial hiện dùng HTTP loopback và loại các biến môi trường kế thừa, trong đó có `UseForwardedHeaders`. Một profile HTTPS qua Caddy cần cấu hình source host hoặc bổ sung cơ chế cấu hình trial có kiểm soát; không hứa thêm env var tùy ý sẽ có tác dụng. Không sửa trực tiếp release đã có provenance. (B4)

Có thể dùng HTTP loopback để thử chức năng với trial hiện tại; kết quả phải ghi rõ **không kiểm chứng HTTPS/secure-cookie**. Không hạ bảo vệ của profile HTTPS để làm thử nghiệm qua. Bản trial tĩnh dùng Caddy + `dist`, có thể dừng Vite. Không bắt buộc Docker/WSL hoặc dịch vụ Node production. Workflow giữ cache/dependency hữu ích và một coordinator cho build nặng. (B5)

## 5. Artifact, cập nhật và rollback

Build CI tạo artifact bất biến gồm `dist` và manifest: frontend commit, lockfile hash, toolchain thực tế, build ID, base path, backend/API contract được kiểm chứng. Không đưa `.env.local`, token, source map riêng tư hay log dữ liệu nghiệp vụ vào gói phát hành. Giá trị `VITE_*` được coi là công khai.

Deploy chuẩn bị thư mục release mới, xác minh checksum, đưa assets vào kho chung theo thao tác chỉ thêm, rồi chuyển con trỏ release theo thao tác nguyên tử đã kiểm chứng trên hệ điều hành đích. Không ghi đè file đang phục vụ. Nếu tên asset đã tồn tại nhưng checksum khác, dừng deploy. Rollback chọn lại HTML/public files của release trước; chỉ thực hiện khi backend contract còn tương thích.

Giữ assets của release hiện tại, release rollback và mọi release còn trong cửa sổ hỗ trợ tab đang mở; không chỉ giữ thư mục cũ ngoài đường dẫn Caddy phục vụ. Trước thử nghiệm, ghi cửa sổ hỗ trợ và danh sách release được giữ vào manifest vận hành. Tab quá cũ nhận thông báo cập nhật có kiểm soát; không tự reload khi có form chưa lưu. Mẫu đầu chưa cài service worker nên không có thêm tầng cache/offline.

## 6. Bằng chứng cần có ở MW-01D

Routing matrix phải gồm `/m`, query/redirect, deep link/reload, JS/CSS thật, asset thiếu, login assets, API 401/403/409, backend ngừng hoạt động và HMR. Thử deploy khi tab cũ chưa tải lazy chunk; thử rollback; bảo toàn bản nháp đang nhập. Ghi cả frontend SHA, backend SHA, Caddy/Vite versions, profile, HTTP/HTTPS, browser/device và artifact hash. Caddy syntax validation, browser emulation và điện thoại thật là các bằng chứng khác nhau. Các kết quả hiện tại đều **NOT_VERIFIED**; xem [acceptance](../acceptance/ACCEPTANCE_MATRIX.md).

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
