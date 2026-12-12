# Chạy lại kiểm chứng ghi MW-01C

Dùng checkout sạch và toolchain đã pin, với Chromium của Playwright. Tái sử dụng bản publish có manifest từ [MW-01B](../../../docs/acceptance/MW-01B.md) và LocalDB `MyWhmsMobileB_Trial`. Runner kiểm tra SHA backend và hash DLL đang nạp. Host fixture đặt mật khẩu ngẫu nhiên trong database thử, tạo mới dữ liệu cho mỗi lần chạy và giữ những đơn đã lưu.

1. Chuẩn bị publish, `$mwScratch`, `$mwPublish`, `$mwCaddy` và host `SessionHttp.dll` theo phần **Chuẩn bị host** của [MW-01B](../mw-01b/README.md#chuẩn-bị-host). Có thể dùng lại host và runtime đã chuẩn bị cho MW-01B. Tạo đường dẫn Data Protection riêng cho lần thử nếu cần.
2. Chạy `npm run dev` trên 5173 và Caddy trên `https://127.0.0.1:8443` với `MW_DEV_BACKEND_PORT=5181`. Runner chỉ dùng profile HTTPS loopback.
3. Trong terminal từ root MobileWeb, chạy fixture host với runner MW-01C. Các biến `MW01B_*` dùng chung giao diện của host fixture.

```powershell
$env:MW01B_KEYS = "$mwScratch/keys"
$env:MW01B_BROWSER = (Resolve-Path 'tests/integration/mw-01c/browser.mjs').Path
$env:MW01B_CADDY = $mwCaddy
$env:MW01B_BACKEND_MANIFEST = Join-Path (Split-Path $mwPublish) 'publish-provenance.json'
$env:MW01B_RESULT = "$mwScratch/mw-01c-runtime-evidence.json"
$env:MW01B_SQL = 'Server=(localdb)\MSSQLLocalDB;Database=MyWhmsMobileB_Trial;Integrated Security=true;Encrypt=false'
Push-Location -LiteralPath "$mwScratch/runtime"
try {
    dotnet exec --depsfile ./MyWHMS.Web.deps.json --runtimeconfig ./MyWHMS.Web.runtimeconfig.json "$mwScratch/host/SessionHttp.dll"
} finally {
    Pop-Location
}
```

Runner báo từng ca PASS và ghi JSON đã loại thông tin đăng nhập. Mất ACK được tạo sau khi backend trả thành công. Ca stale revision dùng một Update cạnh tranh thật. Ca validation dùng dữ liệu tổng hợp với ID khách hàng thiếu. Log host có thể gồm lỗi validation cố ý và request đọc đã bị hủy khi chuyển màn hoặc làm mới phiên. Khi xong, dừng Vite và Caddy do lần thử này khởi động.

## Đối chiếu dữ liệu sau lần chạy

Chạy truy vấn chỉ đọc trên database thử. Thay ID ví dụ bằng `Id` trong ca `MW01C-CREATE` của lần chạy cần đối chiếu.

```sql
DECLARE @DraftId bigint = 9007199254741003;
SELECT o.Id, o.State, o.Revision, o.ReservationOrderId,
       (SELECT COUNT(*) FROM dbo.InventoryReservation r
        WHERE r.WarehouseId = o.WarehouseId AND EXISTS
            (SELECT 1 FROM dbo.SalesOrderLine l WHERE l.SalesOrderId = o.Id AND l.ProductId = r.ProductId))
         AS FixtureReservationRows,
       (SELECT COUNT(*) FROM dbo.InventoryLedger m
        WHERE m.WarehouseId = o.WarehouseId AND EXISTS
            (SELECT 1 FROM dbo.SalesOrderLine l WHERE l.SalesOrderId = o.Id AND l.ProductId = m.ProductId))
         AS FixtureLedgerRows
FROM dbo.SalesOrder o WHERE o.Id = @DraftId;
```
