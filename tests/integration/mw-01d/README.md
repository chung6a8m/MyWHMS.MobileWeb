# Chạy lại kiểm chứng MW-01D

Dùng Windows, Node 24.23.0, npm 11.21.3, .NET 10.0.405, Chromium của Playwright và Caddy 2.11.2 đã đối chiếu checksum. Chuẩn bị backend publish và runtime theo [host MW-01B](../mw-01b/README.md#chuẩn-bị-host), rồi build lại **chỉ** `SessionHttp.csproj` để lấy bằng chứng assembly từ managed host và giao thức dừng host. Runner dùng database thử `MyWhmsMobileB_Trial` hiện có. Không cần build lại MyWHMS.

Dùng hai thư mục artifact live từ checkout sạch với chunk route tạo đơn khác tên. Release B phải khớp HEAD của lần kiểm chứng. Để tái hiện hồ sơ đã ghi, dùng cặp SHA trong [receipt MW-01D](../../../docs/acceptance/MW-01D.md) và `npm run build -- --outDir <thu-muc-rieng>` ở từng SHA, hoặc dùng lại hai artifact cùng manifest. Giữ `dist` và artifact các lần thử trước. Runner dùng `npm run trial -- serve` cho Caddy trên 18080, 18443 và thêm 18081 khi chạy suite đầy đủ. MyWHMS nghe ở 5181. Các cổng này cần trống và Vite có thể dừng.

```powershell
$trialScratch = (New-Item -ItemType Directory '.local/mw-01d repro').FullName
$mwPublish = (Resolve-Path '.local/mw-01b/backend/published').Path
$mwRuntime = (Resolve-Path '.local/mw-01b/fixture/runtime').Path
dotnet build tests/integration/mw-01b/SessionHttp.csproj -c Release `
    --artifacts-path "$trialScratch/obj" -o "$trialScratch/host" "-p:SmokePublishDirectory=$mwPublish"
$env:MW01B_KEYS = (New-Item -ItemType Directory "$trialScratch/keys").FullName
$env:MW01B_BROWSER = (Resolve-Path 'tests/integration/mw-01d/browser.mjs').Path
$env:MW01B_CADDY = (Resolve-Path '.local/mw-01b-tools/caddy.exe').Path
$env:MW01B_BACKEND_MANIFEST = Join-Path (Split-Path $mwPublish) 'publish-provenance.json'
$env:MW01B_RESULT = "$trialScratch/evidence.json"
$env:MW01B_SQL = 'Server=(localdb)\MSSQLLocalDB;Database=MyWhmsMobileB_Trial;Integrated Security=true;Encrypt=false'
$env:MW01D_BACKEND_PUBLISH = $mwRuntime
$env:MW01D_NPM_CLI = (Resolve-Path 'path/to/pinned/npm/bin/npm-cli.js').Path
$env:MW01D_TRIAL_ROOT = "$trialScratch/trial"
$env:MW01D_RELEASE_A = (Resolve-Path 'path/to/release-a').Path
$env:MW01D_RELEASE_B = (Resolve-Path 'path/to/release-b').Path
$env:MW01D_REVIEW_SMOKE = '1' # chọn các ca F05-01/F05-02, đặt '0' để chạy đủ suite
Push-Location -LiteralPath $mwRuntime
try {
    dotnet exec --depsfile ./MyWHMS.Web.deps.json --runtimeconfig ./MyWHMS.Web.runtimeconfig.json `
        "$trialScratch/host/SessionHttp.dll"
} finally {
    Pop-Location
}
```

Runner lấy `Assembly.Location` và SHA-256 từ managed host, đối chiếu với manifest trước khi dùng Caddy. Ca restart dừng app host do fixture tạo, kiểm tra 502, dừng cây tiến trình `serve` do runner khởi động và xác nhận origin đã ngừng nghe. Runner mở lại bằng cùng lệnh public, chạy `dotnet` với đường dẫn tuyệt đối của DLL đã đối chiếu và kiểm tra PID sở hữu cổng 5181. Sau đó browser đăng nhập mới và so sánh toàn bộ Retrieve của Draft đã lưu trước khi dừng. Ca này không gọi lại fixture setup. Runner giữ đơn test và các release đã stage, dừng những tiến trình mà nó khởi động và ghi JSON tránh password, token, cookie hoặc dữ liệu nghiệp vụ thật. [Assembly.Location](https://learn.microsoft.com/en-us/dotnet/api/system.reflection.assembly.location?view=net-10.0) · [PID theo cổng Windows](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netstat).

## Kiểm tra thiết bị thật

Dùng một profile LAN thử riêng, backend chỉ nghe ở loopback như trước. Từ bản sao cấu hình trial, đặt địa chỉ site HTTPS và `bind` về IP/tên LAN đã chọn và dùng CA mà thiết bị thử tin cậy. Chỉ mở cổng trial cho mạng thử được phép. Validate bằng Caddy đã pin. Bật forwarded headers ở host backend theo [Deployment](../../../docs/engineering/DEPLOYMENT.md#3-https-cookie-và-đăng-nhập). Mở cùng origin trên Android Chrome và iOS Safari, kiểm tra trust trước khi đăng nhập bằng tài khoản tổng hợp.

1. Vào `/m/`, đăng nhập MVC và trở lại deep link. Mở cả đơn Nháp lẫn màn xem; xác nhận tên control và vùng chạm của các thao tác chính.
2. Tra cứu khách hàng/sản phẩm bằng tiếng Việt, cuộn popup dài, nhập `0,125`, xoay máy, tăng cỡ chữ và dùng Back. Kiểm tra trường đang nhập, footer, vùng safe area và khả năng quay lại form.
3. Lưu và mở lại Draft. Giữ một tab có dòng đang sửa khi đổi release và đối chiếu thông báo cập nhật. Ghi model, OS, browser/version, origin/TLS, build ID và kết quả từng ca vào receipt. Chỉ ghi `DEVICE_VERIFIED` cho thiết bị đã chạy.
