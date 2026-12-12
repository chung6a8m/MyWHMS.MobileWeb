# Màn mẫu bán hàng trên mobile web

Ngày: 2026-12-12. **MW-01A và MW-01B đã OWNER_ACCEPTED / CLOSED** trong phạm vi demo và đọc dữ liệu thật qua Caddy dev với fixture tổng hợp. MW-01C đã **OWNER_ACCEPTED / CLOSED**, Main CI PASS, trong phạm vi ghi Draft thật qua Caddy dev và recovery trong tab với dữ liệu tổng hợp. MW-01D đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** trong phạm vi artifact tĩnh, stop/reopen và rollback trên Windows loopback. Thiết bị thật, device CA trust, target host và production Sales policy còn `NOT_VERIFIED`. [MW-01A](../acceptance/MW-01A.md) · [MW-01B](../acceptance/MW-01B.md#closeout--2026-12-12) · [MW-01C](../acceptance/MW-01C.md) · [MW-01D](../acceptance/MW-01D.md). MW-02 đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** trong phạm vi Confirm/Cancel/Close và reservation với dữ liệu tổng hợp qua Caddy dev/LocalDB. [MW-02](../acceptance/MW-02.md#closeout--2026-12-13). MW-03 đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** cho khôi phục bản nhập IndexedDB opt-in với dữ liệu tổng hợp. [MW-03](../acceptance/MW-03.md#closeout--2026-12-13).

Tài liệu này cụ thể hóa màn mẫu bằng React + TypeScript + Vite + Ant Design Mobile và TanStack Router/Query đã được Owner chọn. Các giới hạn MVP dưới đây là đề xuất triển khai để giữ increment nhỏ; không phải chính sách nghiệp vụ mới đã được Owner phê duyệt.

## Mục tiêu sử dụng

Người dùng có quyền phù hợp mở `/m/` trên điện thoại, chọn kho, khách hàng và sản phẩm, nhập số lượng/đơn giá, sửa dòng hàng, lưu đơn nháp và mở lại đúng đơn đã lưu. Dữ liệu server tiếp tục nằm trong MyWHMS; client độc lập dùng cùng origin với backend.

Mốc màn mẫu hoàn thành khi luồng này chạy bằng API thật với một tài khoản giới hạn quyền và dữ liệu thử nghiệm. Luồng chạy bằng mock là bằng chứng UI, chưa chứng minh tích hợp nghiệp vụ.

## Luồng và bố cục

1. Bootstrap xác nhận tài khoản, khả năng thao tác và danh sách kho hiện được phép. Chưa xác định được ngữ cảnh thì giữ màn hình khóa; không hiển thị dữ liệu của phiên trước.
2. Danh sách đơn có tìm kiếm, trạng thái và thông tin khách hàng/kho. Tạo đơn chỉ khả dụng khi có quyền; đơn ngoài phạm vi kho không được trả về.
3. Form đầu đơn gồm kho, khách hàng và ngày đơn. Tra cứu khách hàng mở panel riêng; truy vấn có phân trang, trạng thái tải/rỗng/lỗi, hủy kết quả cũ khi đổi từ khóa.
4. Chọn sản phẩm bằng tìm kiếm; thêm vào danh sách dòng hàng. Mỗi dòng có tên, đơn vị tính, số lượng, đơn giá. Chạm dòng mở panel chỉnh sửa; xóa dòng cần hành vi rõ ràng và giữ các dòng còn lại.
5. Nút **Lưu nháp** phản ánh trạng thái đang gửi. Khóa sửa header/dòng trong lúc gửi nhưng giữ giá trị hiển thị. Chỉ thông báo **Đã lưu trên server** sau phản hồi hợp lệ còn đúng account/context generation; gắn `Id`/`Revision` trả về với editor rồi tải lại để đối chiếu. ACK cũ không được thay editor của context mới.
6. Mở lại bằng route có ID, tải đơn server và tiếp tục sửa khi vẫn là Draft và còn quyền. Back từ panel quay về form và giữ dữ liệu, focus trở về dòng liên quan; rời form có dữ liệu chưa lưu cần xác nhận.

Các route đầu tiên: `/m/` chuyển tới `/m/sales/orders`; `/m/sales/orders/new` tạo nháp; `/m/sales/orders/$orderId` mở đơn. Tra cứu dùng popup trong editor, chưa tạo route chọn khách hàng/sản phẩm riêng. Model nhập dùng đúng `OrderDate`, `UnitMeasureId`, `LineId` theo API; không thêm trường ghi chú rồi khiến người dùng hiểu rằng backend đã lưu trường đó.

UI ưu tiên danh sách gọn và panel chỉnh một dòng. Kích thước vùng chạm mục tiêu tối thiểu 44 × 44 CSS px cho thao tác chính; chữ/nút không bị cắt khi tăng cỡ chữ. Sticky footer phải thích ứng với bàn phím và safe area, không che ô đang nhập hoặc thông báo lỗi. Đây là tiêu chí của sản phẩm cần kiểm chứng, không phải kết quả thư viện tự bảo đảm.

## Phạm vi màn mẫu

| Có trong màn mẫu | Để sau màn mẫu |
|---|---|
| Đăng nhập bằng cơ chế backend; bootstrap ngữ cảnh | SSO/JWT/BFF mới; đóng gói native |
| List/Retrieve/Create/Update đơn Draft; MW-02 bổ sung Confirm/Cancel/Close và giữ/giải phóng hàng | Giao hàng, xuất kho, thu tiền từ mobile |
| Tra cứu khách hàng, sản phẩm và kho được phép | CRUD danh mục, phân tuyến, gán khách hàng cho nhân viên |
| Chỉnh số lượng/đơn giá, giữ số chính xác | Chiết khấu, khuyến mãi, hạn mức, bảng giá mới |
| Giữ editor trong bộ nhớ khi chuyển panel và lỗi phục hồi; MW-03 thử khôi phục IndexedDB opt-in với dữ liệu tổng hợp | Bật lưu bền production, offline writes, tự đồng bộ, PWA |

Để giảm phần giao diện đầu tiên, đề xuất tạo mới bằng đơn vị tính cơ sở của sản phẩm vật lý và `TaxId = null`. Đơn đang có thuế hoặc đơn vị tính khác vẫn phải được nhận diện chính xác; chỉ cho xem khi editor chưa hỗ trợ, không tự xóa thuế hoặc đổi đơn vị. Mở rộng hai phần này là thay đổi phạm vi có kiểm chứng riêng.

Giá đề xuất lấy từ trường chuỗi chính xác của danh mục khi API đã được qualification; giá lưu tuân theo validation hiện có của backend. Không tự suy ra chính sách quyền sửa giá hoặc giá riêng theo khách hàng. Màn mẫu đầu tiên ghi tổng nháp là **Chưa chốt** khi server chưa có giá trị. Tính tổng xem trước là phần mở rộng cần quy tắc decimal chính xác riêng, luôn phân biệt với tổng server.

## Ràng buộc từ backend đã quan sát

Baseline: `chung6a8m/MyWHMS@4609ccafcf424718c17a11169769c552f1392ed1`.

- `SalesOrder` có Draft=1, Confirmed=2, Closed=3, Cancelled=4; không có trạng thái Submitted. Lưu nháp không gọi Confirm. Confirm mới chụp đơn vị/giá trị và giữ đủ số lượng hàng trong một giao dịch; thiếu hàng giữ đơn ở Draft. [Lifecycle](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/Services/SalesOrders.cs) · [Reservation](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/domain/STOCK_RESERVATION.md).
- Save đòi kho, khách hàng, ngày và ít nhất một dòng hợp lệ. Dòng có `LineId` dương, duy nhất và ổn định trong editor; số lượng > 0, giá >= 0; giới hạn precision/scale lấy từ contract, không làm tròn ngầm. `Id`, `Revision`, `LineId`, quantity và price được giữ dạng chuỗi theo wire contract. [Requests](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesRequests.cs).
- Các tổng tài chính và snapshot dòng có thể null ở Draft; không chuyển null thành tổng tiền 0. [Details](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesDetails.cs).
- Quyền đơn bán hiện dùng các quyền Warehouse chung; quyền đọc Customer/Product dùng MasterData. Baseline chưa có thuộc tính người bán để giới hạn “chỉ đơn của tôi”. Không dùng bộ lọc UI để tuyên bố đã có chính sách đó. [SalesOrderRow](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesOrderRow.cs) · [CustomerRow](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/MasterData/Customer/CustomerRow.cs).

## Khoảng trống tích hợp phải giải quyết

Customer/Product có endpoint List JSON sẵn, nhưng mobile cần DTO tối thiểu, tìm kiếm/phân trang và kiểm chứng quyền thực tế. Quyền đọc danh mục không được tự nâng thành quyền quản trị. Danh sách kho phải xuất phát từ ngữ cảnh được backend cho phép, không dùng toàn bộ kho rồi lọc bằng UI. Các endpoint/bootstrap dự kiến và adapter được quản lý trong [API contract](../engineering/API_CONTRACT.md).

Màn hình theo vai trò chưa tự tạo ra một mô hình phân quyền Salesperson an toàn. Trước thử nghiệm ngoài nhóm kiểm soát cần quyết định các quyền cấp cho vai trò, phạm vi dữ liệu và các thay đổi backend tương ứng. Server là nơi kiểm tra quyền ở từng request.

## Bảo toàn dữ liệu và phản hồi lỗi

Trong cùng tab, lỗi validation, timeout kiểm tra phiên hoặc hết phiên không xóa phần đang nhập. Sau đăng nhập lại cùng tài khoản phải xác thực ngữ cảnh mới trước khi mở editor. Khi đổi tài khoản hoặc mất quyền, che dữ liệu cũ và khóa thao tác; không gắn editor/query cache của tài khoản cũ vào tài khoản mới. Khôi phục chỉ diễn ra khi tài khoản gốc và quyền hiện hành được xác nhận.

Save hiện chưa có operation receipt bảo đảm retry an toàn. Mất phản hồi sau dispatch là **Chưa rõ kết quả**: giữ dữ liệu, dừng tự gửi lại, đối chiếu dữ liệu server. Không tự kết luận bản ghi tìm thấy là cùng lần Create khi không có định danh đủ mạnh. Khi đã biết offline, từ chối trước dispatch; không xếp hàng hoặc lưu mutation để tự gửi lúc reconnect. Mặc định refresh/đóng tab có thể mất phần chưa lưu; MW-03 thử khôi phục IndexedDB opt-in trên cùng origin/browser profile với dữ liệu tổng hợp, xác minh tài khoản/quyền/kho và revision, giữ khóa khi chưa rõ kết quả ghi, hết hạn 24 giờ hoặc xóa cục bộ. UI phải nói rõ giới hạn, không tự replay và không tuyên bố đã kiểm chứng OS tab eviction trên thiết bị thật. Đơn đã lưu được mở lại từ server sau khi chạy lại môi trường, không reseed. Xem [session và drafts](../engineering/SESSION_AND_DRAFTS.md).

## Nghiệm thu

Áp dụng [MW-G01–MW-G10](../acceptance/ACCEPTANCE_MATRIX.md). Dùng ít nhất một tài khoản có quyền và một tài khoản bị giới hạn; không chỉ demo bằng admin. Browser automation ở kích thước điện thoại và thử trên điện thoại thật là hai loại bằng chứng riêng. Màn mẫu đạt không đồng nghĩa đã đủ điều kiện triển khai production.
