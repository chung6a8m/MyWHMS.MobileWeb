# API contract cho MobileWeb

## Trạng thái và nguồn chuẩn

Tài liệu thiết kế ngày 2026-12-12. Các endpoint ở mục 1 đã có tại baseline `chung6a8m/MyWHMS` **`4609ccafcf424718c17a11169769c552f1392ed1`**. MW-BE-01 triển khai hợp đồng ở mục 2 qua [MyWHMS PR #37](https://github.com/chung6a8m/MyWHMS/pull/37), merge `a4e97dcfbf9cece6e669bac209683628fe7c45a2`. Cùng backend merge này được dùng trong kiểm chứng đọc MW-01B và kiểm chứng ghi MW-01C qua Caddy dev. [Backend CI](../acceptance/MW-BE-01.md) · [Closeout đọc](../acceptance/MW-01B.md#closeout--2026-12-12) · [Kiểm chứng ghi](../acceptance/MW-01C.md).

Client gọi URL tương đối bắt đầu bằng `/Services/` hoặc `/Account/`, qua cùng origin. JSON dùng tên thuộc tính PascalCase đúng backend; không tự thêm wrapper `data`, chuyển toàn bộ ID thành số, hoặc đổi Sales request sang `SaveRequest.Entity`.

MW-01D kiểm chứng cùng backend merge và contract `mobile-v1` qua Caddy phục vụ artifact tĩnh. Manifest của artifact ghi backend revision đích. Receipt ghi riêng cặp artifact và backend DLL thực sự chạy, gồm smoke Bootstrap, Create/Update/Retrieve và chặn ghi khi phiên bản không tương thích. [Hồ sơ MW-01D](../acceptance/MW-01D.md).

## 1. Hợp đồng đã có tại baseline

| Endpoint | Request / response cần dùng | Quyền hoặc giới hạn |
|---|---|---|
| `GET /Account/SessionStatus` | Trả `UserId` (chuỗi rỗng khi chưa đăng nhập), `IssuedUtc`, `ExpiresUtc` và `AccountInactive`. Cờ `refreshToken=true` cấp cookie `CSRF-TOKEN`. | Khi `X-MyWHMS-Account` khớp principal, `refreshAuthorization=true` trả `UserData` và `DeniedServiceActions`, còn `refreshWarehouseScope=true` trả `Warehouses`. Đối chiếu `UserId` trên mỗi phản hồi trước khi dùng ngữ cảnh. |
| `POST /Account/Login` | `{ Username, Password }`; thành công là `ServiceResponse` | Dùng cookie, antiforgery và rate limiter hiện có. Header expected-account được kiểm tra khi phục hồi phiên. |
| `POST /Services/Sales/SalesOrder/List` | Serenity `ListRequest`; response `Entities` và thông tin phân trang | `Warehouse:View`; query đã lọc warehouse scope. |
| `POST /Services/Sales/SalesOrder/Retrieve` | `{ Id }`; response `{ Entity, Lines, HasOpenDeliveries }` | `Warehouse:View` và scope; không phải chỉ một `Entity`. |
| `POST /Services/Sales/SalesOrder/Create` | Body phẳng `SalesOrderSaveRequest`, bỏ `Id`/`Revision`; response `{ Id, Revision, State }` | `Warehouse:Create`, scope và validation nghiệp vụ. |
| `POST /Services/Sales/SalesOrder/Update` | Body phẳng với `Id`, `Revision` mới nhất | `Warehouse:Update`, scope; chỉ sửa Draft, revision cũ bị từ chối. |
| `POST /Services/MasterData/Customer/List` | `ListRequest` / `Entities` | `MasterData:Read`; chỉ là danh mục chung, không có scope khách hàng theo nhân viên. |
| `POST /Services/MasterData/Product/List` | Dùng `UnitPriceText`, `BaseUnitMeasureId`, `BaseUnitMeasureName` | `MasterData:Read`; tránh đọc giá qua JavaScript `number`. |
| `POST /Services/MasterData/UnitMeasure/List` | Đơn vị tính | Dùng quyền đọc danh mục hiện có. |

[SessionStatus][session] · [Login][account] · [Sales endpoints][sales-endpoints] · [Sales list và warehouse scope][sales-lists] · [Sales DTO][sales-dto] · [Sales details][sales-details] · [Customer endpoint][customer] · [Product endpoint][product-endpoint] · [Product row][product] · [UnitMeasure endpoint][unit]

Màn mẫu tạo đơn với đơn vị cơ sở, `TaxId: null`. Draft có thuế hoặc đơn vị khác chỉ đọc cho tới khi round-trip và lookup tương ứng được kiểm chứng; không âm thầm đổi dữ liệu. Nếu mở lựa chọn đơn vị quy đổi/thuế, qualification phải thêm `ProductUnitConversion/List` (`FactorText`) và `Settings/Tax/List` (`PercentageText`, quyền settings), hoặc projection hẹp được backend hỗ trợ. Không cấp thêm quyền quản trị chỉ để mở một picker.

### Giá trị, dòng hàng và trạng thái

- `Id`, `Revision` và `LineId` là chuỗi chữ số biểu diễn số nguyên dương trong miền Int64, tối đa `9223372036854775807`. `WarehouseId`, `CustomerId`, `ProductId`, `UnitMeasureId` và `TaxId` dùng int32 theo DTO, riêng `TaxId` có thể là `null`. Client cấp `LineId` duy nhất trong đơn và giữ ID của các dòng còn lại khi sửa, xóa hoặc sắp xếp.
- `Quantity`, `UnitPrice`: chuỗi decimal invariant, dấu `.`, không phân tách hàng nghìn/ký hiệu mũ, tối đa 13 chữ số phần nguyên và 6 chữ số lẻ. Quantity > 0, UnitPrice >= 0. UI giữ chuỗi khi nhập; chuẩn hóa có chủ ý, không `parseFloat` rồi serialize lại.
- `OrderDate`: ngày lịch `yyyy-MM-dd`, không đổi qua UTC làm lệch ngày. Ngày nhận từ `Entity.OrderDate` phải được adapter xác nhận định dạng thực tế trước khi đưa vào picker.
- Draft có ít nhất một dòng hợp lệ. State backend: `Draft=1`, `Confirmed=2`, `Closed=3`, `Cancelled=4`. Màn mẫu MW-01C chỉ Create/Update/Retrieve Draft; các state khác không sửa Draft. MW-02 bổ sung Confirm/Cancel/Close trên bản đã lưu theo quyền và trạng thái; xem mục 4 và [closeout](../acceptance/MW-02.md#closeout--2026-12-13).
- Tổng tiền phía client nếu có phải ghi là tạm tính; dùng decimal chính xác và cùng chính sách làm tròn được kiểm chứng. Giá trị đã xác nhận từ server là chuẩn. Không hiển thị số tổng Draft thiếu/null như giá trị đã chốt.

Nguồn: [Sales DTO][sales-dto], [SalesOrder row][sales-row], [Sales business service][sales-service], [Sales states][sales-states].

## 2. Hợp đồng backend đã triển khai: MW-BE-01

`GET /Services/Mobile/V1/Bootstrap` đã triển khai sau baseline khảo sát. [Source bootstrap](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Mobile/MobileBootstrapController.cs) · [Hợp đồng backend và ma trận quyền](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/docs/engineering/MW-BE-01-MOBILE-API.md). Native MVC vẫn là client hiện hữu; không có client live execution trong bằng chứng MW-BE-01.

```ts
type MobileBootstrapV1 = {
  SchemaVersion: 1;
  ApiContractVersion: 'mobile-v1';
  UserId: string;
  Username: string;
  DisplayName: string;
  Permissions: string[];
  Capabilities: {
    CanReadSalesDrafts: boolean;
    CanCreateSalesDraft: boolean;
    CanUpdateSalesDraft: boolean;
  };
  Warehouses: { Id: number; Name: string }[];
  IssuedUtc: string | null;
  ExpiresUtc: string | null;
};
```

Yêu cầu: active principal; `Cache-Control: no-store`; cấp `CSRF-TOKEN` hiện hành; kiểm tra expected-account khi có header; phiên bị đổi không được trả context tài khoản mới cho editor cũ. Bootstrap là passive check, không tự gia hạn ticket. Thời gian lấy từ ticket thật, không tính giả từ đồng hồ client. Sai phiên bản schema hoặc thiếu field bắt buộc phải chặn ghi và báo client không tương thích.

Bootstrap success trả HTTP 200 JSON và cấp cookie `CSRF-TOKEN`; gửi request token qua `X-CSRF-TOKEN` cho POST, kể cả List/Retrieve. Anonymous/expired trả JSON 401 `NotLoggedIn`; inactive trả 401 với header `X-MyWHMS-Session-Error: AccountInactive` và JSON `NotLoggedIn`; sai expected-account trả 409 `AccountChanged`. Các lỗi phiên không trả context; unsupported version path trả 404. Success và lỗi phiên `no-store`. Initial bootstrap có thể không gửi expected-account; sau khi xác lập account phải gửi ID chính xác. Client chặn ghi khi response không tương thích.

`Permissions` là quyền hiệu lực do server tính. `Capabilities` phục vụ hiển thị và preflight, không thay authorization của từng request. `Warehouses` là danh sách đọc được, không tự chứng minh quyền ghi. Backend hiện không trả role membership qua `UserData`; không suy ra “thuộc vai trò Sales” từ một tập quyền.

Backend dùng `Warehouse:*` chung cho nhiều module. Trial account không phải admin, có `MasterData:Read`, `Warehouse:View`, `Warehouse:Create`, `Warehouse:Update` và grant kho rõ ràng; các capabilities read/create/update ánh xạ tương ứng View/Create/Update. Ma trận quyền thực tế đã ghi trong [hợp đồng backend](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/docs/engineering/MW-BE-01-MOBILE-API.md#effective-permissions-for-the-synthetic-trial-account), gồm các đường đọc/ghi ngoài UI mobile. Trước rollout cho Sales thật cần Owner decision và backend qualification riêng; thêm mobile-access gate hoặc ẩn menu không thu hẹp quyền của các endpoint hiện có. Nếu role không được đọc toàn bộ master data, bổ sung projection read-only với field allowlist và permission riêng, cùng contract test. Không âm thầm cấp `MasterData:Manage`/quyền kho rộng hơn để vượt lỗi truy cập.

Lookup đã qualified trên backend: dùng POST Customer/List và Product/List, `ContainsText`, `Sort: ["Name", "Id"]`, `Skip` và `Take` dương, `ColumnSelection: 3` và `IncludeColumns` tường minh. Customer gồm `Id`, `Number`, `Name`; Product thêm `BaseUnitMeasureId`, `BaseUnitMeasureName`, `UnitPriceText` và `Criteria: [["Physical"], "=", true]`. Đọc `Entities`, `TotalCount`; đây không phải field-level authorization mới. Chi tiết: [lookup contract](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/docs/engineering/MW-BE-01-MOBILE-API.md#lookup-requests-for-the-trial-client).

Dùng bootstrap v1 cho live adapter thay vì đường khảo sát SessionStatus hai bước. Client production không tải Razor metadata, eval dynamic script hoặc import code Serenity UI.

MW-01B dùng `SessionStatus?refreshToken=true` trước khi đăng nhập lại tại chỗ, sau đó kiểm tra lại `Bootstrap` với tài khoản đã xác nhận. SalesOrder List dùng phân trang, chọn cột tường minh, lọc kho qua `EqualityFilter` và tìm theo mã đơn hoặc tên khách hàng qua `Criteria`. Retrieve nhận `Entity`, `Lines` và `HasOpenDeliveries`. Adapter giữ ID, revision và số thập phân dưới dạng chuỗi, lấy phần ngày lịch từ giá trị ISO của Serenity và ánh xạ các trường tổng null hoặc được Serenity lược bỏ thành `null`. [Live adapter](../../src/shared/api/live-gateway.ts) · [Sales list và warehouse scope][sales-lists] · [Sales details][sales-details].

MW-01C mở ghi Draft trên cùng backend `a4e97dcfbf9cece6e669bac209683628fe7c45a2`. Để cho phép sửa đơn hiện có, client kiểm tra `Physical` và `BaseUnitMeasureId` qua Product/List theo nhóm ID tối đa 50, với quyền đọc danh mục hiện hành. Dòng thiếu thông tin hoặc nằm ngoài phạm vi mẫu chỉ xem. Create bỏ `Id` và `Revision`; Update mang cả hai. ACK phải có `State: 1` và revision `"1"` khi Create hoặc đúng revision kế tiếp và cùng ID khi Update. Context phải còn hiệu lực trước khi dùng ACK. [Sales endpoint tại SHA đã chạy](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Sales/SalesEndpoints.cs) · [Nguồn tăng revision](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Sales/Services/SalesOrders.cs) · [Hồ sơ MW-01C](../acceptance/MW-01C.md).

## 3. Adapter, lỗi và tương thích

Adapter ở `src/shared/api/` phải phân biệt endpoint đọc/ghi; List/Retrieve dùng POST nhưng vẫn là thao tác đọc. Response kiểm tra HTTP status, content type, JSON `Error`, header `X-MyWHMS-Session-Error`, rồi schema riêng của endpoint. JSON lỗi có thể đi cùng HTTP 400; không giả định mọi AccessDenied là 403. HTML login, JSON hỏng và acknowledgement thiếu Id/Revision không được báo lưu thành công. [Filter phiên][session-filter] và [Serenity authorization][service-auth] xác nhận các trường hợp này.

Fixtures tối thiểu gồm list, retrieve có Lines, save acknowledgment, 400 validation, stale revision, 401, 409 account change, CSRF rejection và HTML bất ngờ. Fixture ghi backend SHA; CI mock không phải bằng chứng backend thật. Khi release, lưu cặp frontend SHA + backend SHA + `ApiContractVersion`; nâng phiên bản khi phá contract. Chỉ lưu payload tổng hợp đã bỏ thông tin nhạy cảm.

Xử lý recovery, retry và mất ACK theo [Session and drafts](SESSION_AND_DRAFTS.md).

## 4. MW-02 — vòng đời đơn bán đã lưu

Tại cùng backend `a4e97dcfbf9cece6e669bac209683628fe7c45a2`, MobileWeb gọi `POST /Services/Sales/SalesOrder/{Confirm,Cancel,Close}` với body phẳng `{ Id, Revision }` dạng chuỗi Int64. ACK phải trả đúng `Id`, `Revision` kế tiếp và State đích. Client tải lại Retrieve để hiển thị trạng thái, dòng hàng và tổng tiền từ server. [SalesOrderEndpoint](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Sales/SalesEndpoints.cs) · [SalesDocumentRequest/Response](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Sales/SalesRequests.cs).

| Lệnh | Điều kiện trạng thái | Quyền hiệu lực | Kết quả |
|---|---|---|---|
| Confirm | Nháp (`1`) | `Warehouse:Confirm` | Đã xác nhận (`2`); chốt tổng và giữ hàng toàn đơn trong giao dịch. |
| Cancel | Nháp (`1`) hoặc Đã xác nhận (`2`); không còn phiếu giao mở | `Warehouse:Cancel` | Đã hủy (`4`); giải phóng lượng còn giữ nếu có. |
| Close | Đã xác nhận (`2`); không còn phiếu giao mở | `Warehouse:Close` | Đã đóng (`3`); giải phóng lượng còn giữ. |

Client đọc quyền trong `mobile-v1.Permissions` và `HasOpenDeliveries` trong Retrieve. Backend kiểm tra lại quyền, kho, revision, trạng thái và điều kiện phiếu giao trong giao dịch. Xung đột revision/trạng thái yêu cầu tải bản hiện tại. `InsufficientAvailableStock` và `SalesOrderPendingDeliveries` là lỗi nghiệp vụ rõ ràng. [SalesOrders](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Sales/Services/SalesOrders.cs) · [InventoryReservations](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Inventory/Services/InventoryReservations.cs).

Với lệnh vòng đời, client phân loại các mã nghiệp vụ HTTP 400 đã đối chiếu tại backend `a4e97dc`, gồm `ProductNotPhysical`, `SalesAmountOverflow`, `InventoryBusy` và các lỗi số lượng, đơn vị hoặc dữ liệu giữ hàng. Các mã đã xác minh tương ứng với lệnh bị từ chối trong giao dịch. Client giữ khóa `OutcomeUnknown` khi phản hồi bị mất, sai cấu trúc, lỗi 5xx hoặc chứa mã nghiệp vụ ngoài danh sách. [ProductUnitSnapshots](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/MasterData/Services/ProductUnitSnapshots.cs) · [CommercialAmounts](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Common/CommercialAmounts.cs) · [InventoryLocks và rollback](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/src/MyWHMS.Web/Modules/Inventory/Services/InventoryLocks.cs).

[session]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Membership/Account/AccountPage.Session.cs
[account]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Membership/Account/AccountPage.cs
[sales-endpoints]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesEndpoints.cs
[sales-lists]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesLists.cs
[sales-dto]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesRequests.cs
[sales-details]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesDetails.cs
[customer]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/MasterData/Customer/CustomerEndpoint.cs
[product-endpoint]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/MasterData/Product/ProductEndpoint.cs
[product]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/MasterData/Product/ProductRow.cs
[unit]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/MasterData/UnitMeasure/UnitMeasureEndpoint.cs
[sales-row]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesOrderRow.cs
[sales-service]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/Services/SalesOrders.cs
[sales-states]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/Services/SalesContracts.cs
[session-filter]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Common/Authentication/SessionRequestFilter.cs
[service-auth]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/vendor/serenity/src/web/Mvc/Authorization/ServiceAuthorizeAttribute.cs
