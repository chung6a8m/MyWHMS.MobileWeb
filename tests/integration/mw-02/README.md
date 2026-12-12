# Chạy kiểm chứng MW-02

Profile Caddy dev HTTPS trên Windows loopback. Dùng Node 24.23.0, npm 11.21.3, Chromium Playwright, Caddy 2.11.2, host `SessionHttp.dll` từ [MW-01D](../mw-01d/README.md) và bản publish MyWHMS `a4e97dcfbf9cece6e669bac209683628fe7c45a2` với manifest gốc. Cần `sqlcmd` và LocalDB `MyWhmsMobileB_Trial` hiện có. Runner kiểm tra SHA của assembly đang nạp trước khi tạo dữ liệu.

1. Commit candidate và kiểm tra checkout sạch. Chạy `npm run dev` trên 5173 và Caddy theo [profile MW-01C](../mw-01c/README.md) trên `https://127.0.0.1:8443` với backend port 5181.
2. Từ root MobileWeb, chạy host fixture với runner MW-02. Dùng thư mục evidence và Data Protection riêng cho lần chạy.

```powershell
$mw02Scratch = (New-Item -ItemType Directory '.local/mw-02-run').FullName
$mw02Host = (Resolve-Path '.local/mw-01d/review-host/SessionHttp.dll').Path
$mw02Runtime = (Resolve-Path '.local/mw-01b/fixture/runtime').Path
$env:MW01B_KEYS = (New-Item -ItemType Directory "$mw02Scratch/keys").FullName
$env:MW01B_BROWSER = (Resolve-Path 'tests/integration/mw-02/browser.mjs').Path
$env:MW01B_CADDY = (Resolve-Path '.local/mw-01b-tools/caddy.exe').Path
$env:MW01B_BACKEND_MANIFEST = (Resolve-Path '.local/mw-01b/backend/publish-provenance.json').Path
$env:MW01B_RESULT = "$mw02Scratch/evidence.json"
$env:MW01B_SQL = 'Server=(localdb)\MSSQLLocalDB;Database=MyWhmsMobileB_Trial;Integrated Security=true;Encrypt=false'
Push-Location -LiteralPath $mw02Runtime
try {
    dotnet exec --depsfile ./MyWHMS.Web.deps.json --runtimeconfig ./MyWHMS.Web.runtimeconfig.json $mw02Host
} finally {
    Pop-Location
}
```

Runner tạo kho, hàng hóa, khách hàng và đơn tổng hợp riêng cho mỗi lượt. Tồn ban đầu đi qua StockAdjustment Create/Confirm/Post. Sau từng lệnh vòng đời, SQL chỉ đọc đối chiếu tồn, reservation claim và số dòng ledger. Giữ dữ liệu trial sau kiểm chứng. Có thể đặt `MW02_SCREENSHOT` là đường dẫn ngoài repo để lưu ảnh dialog bằng dữ liệu tổng hợp. Dừng Vite và Caddy do lần kiểm chứng khởi động khi hoàn tất.

Ca thất lạc ACK để backend hoàn tất lệnh rồi ngắt response tại trình duyệt. Ca hết phiên dùng đồng hồ của fixture host. Bộ `npm run test:e2e:live` dùng HTTP fixture riêng để thử offline, ACK sai cấu trúc và ACK đến muộn sau khi đổi tài khoản. [Ca và kết quả MW-02](../../../docs/acceptance/MW-02.md).

Runner cũng kiểm chứng F06-01 bằng cách đổi `Physical` của một sản phẩm tổng hợp sau khi mở đơn Nháp. F06-02 mở phiếu giao sau lần Retrieve đầu và chèn một lượt Retrieve 503 tại trình duyệt. Response từ chối lệnh, các lượt Retrieve thành công và đối chiếu tồn dùng backend và LocalDB thật.
