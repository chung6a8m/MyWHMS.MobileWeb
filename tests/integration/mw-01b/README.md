# Chạy lại kiểm chứng đọc MW-01B

Dùng checkout sạch tại SHA cần thử trên Windows với Node 24.23.0, npm 11.21.3, .NET SDK 10.0.405, runtime 10.0.16, LocalDB, Caddy 2.11.2 và Chromium của Playwright. Dùng bản publish MyWHMS kèm manifest từ [hồ sơ MW-01B](../../../docs/acceptance/MW-01B.md). Bộ kiểm tra đối chiếu hash DLL đang dùng với publish manifest. Dữ liệu thử nằm trong database riêng `MyWhmsMobileB_Trial` trên LocalDB `MSSQLLocalDB`. Fixture đặt mật khẩu ngẫu nhiên, tạo dữ liệu tổng hợp, thay đổi quyền và phục hồi trạng thái active của tài khoản thử.

## Chuẩn bị host

Từ root MobileWeb, điều chỉnh đường dẫn publish và Caddy theo vị trí trên máy. Nếu thiếu dependencies hoặc Chromium, chạy `npm ci` và `npm exec -- playwright install --only-shell chromium`.

```powershell
$mwPublish = (Resolve-Path '.local/mw-01b/backend/published').Path
$mwCaddy = (Resolve-Path '.local/mw-01b-tools/caddy.exe').Path
$mwScratch = (New-Item -ItemType Directory -Force '.local/mw-01b/review-repro').FullName
sqlcmd -S '(localdb)\MSSQLLocalDB' -E -C -b -Q "IF DB_ID(N'MyWhmsMobileB_Trial') IS NULL CREATE DATABASE [MyWhmsMobileB_Trial];"
dotnet build tests/integration/mw-01b/SessionHttp.csproj -c Release --artifacts-path "$mwScratch/obj" -o "$mwScratch/host" "-p:SmokePublishDirectory=$mwPublish"
Copy-Item -LiteralPath $mwPublish -Destination "$mwScratch/runtime" -Recurse
```

Chọn thư mục scratch mới nếu đã có bản copy runtime. Chạy `npm run dev` từ terminal thứ hai. Chạy Caddy ở hai terminal khác từ root MobileWeb bằng `caddy run --config Caddyfile.dev --adapter caddyfile` với `MW_DEV_BACKEND_PORT=5181` và mỗi terminal dùng một giá trị `MW_DEV_ORIGIN` là `http://127.0.0.1:8080` hoặc `https://127.0.0.1:8443`. Có thể gọi binary từ đường dẫn tải về. Vite nghe ở 5173.

Trong terminal đã chuẩn bị host, chạy tiếp:

```powershell
$env:MW01B_KEYS = "$mwScratch/keys"
$env:MW01B_BROWSER = (Resolve-Path 'tests/integration/mw-01b/browser.mjs').Path
$env:MW01B_CADDY = $mwCaddy
$env:MW01B_BACKEND_MANIFEST = Join-Path (Split-Path $mwPublish) 'publish-provenance.json'
$env:MW01B_RESULT = "$mwScratch/runtime-evidence.json"
$env:MW01B_SQL = 'Server=(localdb)\MSSQLLocalDB;Database=MyWhmsMobileB_Trial;Integrated Security=true;Encrypt=false'
Push-Location -LiteralPath "$mwScratch/runtime"
try {
    dotnet exec --depsfile ./MyWHMS.Web.deps.json --runtimeconfig ./MyWHMS.Web.runtimeconfig.json "$mwScratch/host/SessionHttp.dll"
} finally {
    Pop-Location
}
```

Kết quả thành công xuất từng mã ca PASS và ghi JSON có expected/observed, SHA client/backend, hash, môi trường, browser và fixture. Runner dùng CA thử nghiệm qua Chromium với lỗi trust được bỏ qua, kiểm tra riêng cờ `Secure` trên cookie. Ca offline dùng cơ chế ngắt mạng của Chromium. Ca mismatch thay version trong response của Bootstrap qua Playwright, còn thu hồi quyền, vô hiệu hóa tài khoản và hết phiên đều dùng host MyWHMS với fixture LocalDB. File kết quả chỉ ghi trường quan sát cần thiết, không ghi giá trị cookie, mật khẩu hay token.

Dừng Vite và Caddy bằng Ctrl+C ở các terminal tương ứng. Chạy `npm run test:e2e:live -- --grep 'one consistent revision'` để kiểm tra riêng ca cùng ID và revision mới bằng HTTP fixture.
