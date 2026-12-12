# Session, bản nháp và recovery

## Phạm vi

MW-01B triển khai state machine phiên cho đọc dữ liệu và xem trước đơn trong SPA. MW-01C dùng cùng phiên cho ghi Draft và xử lý kết quả ghi. Baseline backend là `4609ccafcf424718c17a11169769c552f1392ed1`, với `mobile-v1` tại merge `a4e97dcfbf9cece6e669bac209683628fe7c45a2`. [Hồ sơ MW-01B](../acceptance/MW-01B.md) · [Hồ sơ MW-01C](../acceptance/MW-01C.md) · [WHMS-UX-01][ux] · [Startup][startup].

Màn mẫu giữ nội dung chưa lưu trong **bộ nhớ tab**. Draft đã được backend xác nhận lưu có thể mở lại từ server. Bản thử MW-03 bổ sung khôi phục qua IndexedDB theo §6.

## 1. Auth và request binding

Backend dùng cookie `.AspNetAuth`, ticket 30 phút, sliding expiration; trạng thái tài khoản active được kiểm tra ở server. Client không đọc cookie auth, không tạo JWT hoặc lưu password/access token trong storage. Request dùng `credentials: 'same-origin'` và URL cùng origin.

Khi mở app chưa có editor, gọi bootstrap v1; anonymous chuyển đến login hiện có với return URL nội bộ dưới `/m/`. Không đưa URL ngoài origin vào return URL. Sau login, bootstrap lại trước khi hiện dữ liệu. Khi phiên hết hạn trong lúc nhập, dùng form phục hồi trong SPA gọi `/Account/Login` để giữ editor; không điều hướng toàn trang làm mất dữ liệu mà không cảnh báo.

Mỗi request bảo vệ gửi `X-MyWHMS-Account` bằng UserId đã được server xác nhận cho editor hiện tại. Header giúp server phát hiện yêu cầu gửi từ ngữ cảnh tài khoản cũ. Với mỗi POST, kể cả List/Retrieve, đọc token hiện hành từ cookie `CSRF-TOKEN` và gửi qua `X-CSRF-TOKEN`. Trước khi phục hồi phiên, gửi `GET /Account/SessionStatus?refreshToken=true` để lấy token cho login. Sau login, làm mới CSRF, authorization và warehouse scope, rồi đối chiếu `UserId` với chủ editor trước khi dùng ngữ cảnh mới. `SessionStatus` vẫn trả danh tính từ cookie hiện hành khi danh tính đó khác tài khoản trong header. Client phải khóa editor cũ ngay khi phát hiện lệch tài khoản. [SessionStatus][status].

## 2. State machine được yêu cầu

| State phía client | Hành vi |
|---|---|
| `bootstrapping` / `checking` | Chặn ghi trong lúc xác minh; dùng một promise cho các check đồng thời. |
| `ready` | Hiện dữ liệu theo account/scope đã xác minh; cho phép thao tác được quyền. |
| `unavailable` | Báo không kiểm tra được kết nối; giữ editor, không giả lập logout hoặc tự gửi lại lệnh. |
| `reauthenticating` | Giữ editor và focus cần phục hồi; password chỉ trong form hiện hành. |
| `NotLoggedIn` | Khóa ghi, cho phép khôi phục cùng tài khoản. |
| `AccountChanged` / `AccountInactive` | Che dữ liệu cũ; không gán editor cũ cho tài khoản mới. |
| `AccessRevoked` / `WarehouseScopeDenied` | Khóa phần dữ liệu bị thu hồi; refresh context không tự mở lại nếu quyền chưa trở lại. |
| `OutcomeUnknown` | Lệnh đã có thể tới server nhưng chưa có ACK hợp lệ; ngăn gửi trùng và yêu cầu kiểm tra kết quả. |

Đây là các state dự kiến của MobileWeb. Với API được bảo vệ, filter phiên trả 401/`NotLoggedIn`, 409/`AccountChanged` hoặc 400/`AntiforgeryRejected`. Trường hợp tài khoản bị vô hiệu hóa trả 401 với `AccountInactive` ở header và `NotLoggedIn` trong `Error.Code`. Client đọc cả status, header và `Error.Code` để phân loại lỗi. [SessionRequestFilter][filter].

`POST /Account/Login` kiểm tra expected account ngay trong action, trước khi cấp cookie, và báo lệch qua `Error.Code = AccountChanged`. Login có thể trả 429 hoặc lỗi CSRF HTTP 400 với body ngoài JSON. Adapter cần kiểm tra status và content type trước khi đọc body, giữ editor bị khóa cho đến khi tài khoản gốc và quyền hiện hành được xác nhận lại. [Login action][login] · [Native session manager][manager].

Trước mutation, refresh nếu snapshot cũ hơn 60 giây, ticket đã hết hạn hoặc có kiểm tra đang chạy. Khi tab được hiện lại, nhận thông báo đổi account, hoặc phục hồi từ bfcache, xác minh trước khi mở nội dung/ghi. Bootstrap passive không gia hạn phiên. Dùng generation counter để loại response hoàn tất sau khi account/context đã đổi; abort request cũ không chứng minh server chưa thực thi.

Query key phải chứa UserId và warehouse context phù hợp. Khi account đổi, hủy query đang chờ và xóa cache account cũ; form chưa lưu được cô lập khỏi tài khoản mới. Khi quyền bị thu hồi, ngừng hiển thị dữ liệu không còn được phép. BroadcastChannel `MyWHMS.Session` với thông báo `changed` có thể dùng chung với MVC; luôn xác minh lại ở server, không tin thông báo làm nguồn danh tính. Nếu trình duyệt không hỗ trợ channel, visibility/preflight vẫn phải hoạt động. Nguồn hành vi tham khảo: [native session manager][manager], [native state rules][state].

## 3. Ghi dữ liệu và mất acknowledgement

Mutation dùng `networkMode: 'always'`, `retry: false`; chặn offline trước dispatch và không persist/resume mutation queue. Chỉ `retry: false` chưa ngăn được hành vi pause/resume khi mất mạng. Reconnect chỉ xác minh phiên và làm mới query, không thực thi lệnh người dùng đã bấm lúc offline. Tín hiệu online của trình duyệt không chứng minh kết nối thật; lỗi sau dispatch vẫn là outcome chưa biết. Read retry có giới hạn chỉ áp dụng cho endpoint được phân loại đọc, kể cả POST List/Retrieve.

Chặn double-tap trong lúc một save đang chạy; giữ payload và revision đã gửi. Mẫu đầu khóa sửa header/dòng trong `saving`, vẫn hiển thị giá trị, rồi mở lại khi có kết quả phù hợp; `OutcomeUnknown` giữ snapshot và khóa gửi lại tới khi đối chiếu rõ. Cách này tránh ACK/Retrieve reset đè lên input nhập sau snapshot. Chỉ báo thành công khi JSON đúng schema chứa `Id`, `Revision`, `State` và generation vẫn khớp; sau đó Retrieve lại khi cần dữ liệu server. ACK của account/context cũ không được tạo toast, đổi route hoặc gán ID/revision vào editor mới. Toast thành công không xuất hiện cho HTML login, response hỏng hoặc lỗi business trong body.

| Kết quả | Xử lý |
|---|---|
| Validation rõ ràng | Giữ dữ liệu đã nhập, gắn lỗi, cho sửa. |
| CSRF/phiên từ chối trước action | Khôi phục context; người dùng chủ động bấm Save lại, không tự replay. |
| `SalesOrderRevisionConflict` | Giữ bản đang nhập riêng; tải bản hiện tại và cho người dùng quyết định đối chiếu. Không ghi đè hoặc chỉ thay revision rồi gửi lại. |
| Mất kết nối/timeout/5xx/ACK không hợp lệ sau dispatch | Chuyển `OutcomeUnknown`; không kết luận “chưa lưu”. |

MW-01C đặt timeout Save 30 giây. Trong preflight do Save khởi tạo, editor còn hiện snapshot đang gửi nhưng bị khóa. Nếu Bootstrap xác nhận cùng account và cùng phạm vi quyền, lần bấm Save hiện tại tiếp tục. Nếu context đổi, người dùng cần thao tác lại từ màn đã xác minh. Khi nhận ACK Update, client khóa chỉnh sửa cho tới khi Retrieve được revision đã nhận hoặc mới hơn.

Khi Retrieve trả một đơn chỉ xem, tài khoản gốc có thể mở **Bản nhập trong tab** để so sánh với bản server. Phần này chỉ hiện khi tài khoản còn quyền đọc đơn, cập nhật Draft, đọc danh mục và truy cập cả kho của đơn hiện tại lẫn kho trong bản nhập. Bỏ bản nhập cần xác nhận. Nếu ACK trước đó bị mất, bỏ nội dung vẫn giữ khóa gửi lại trong tab.

SalesOrder Create/Update baseline không có `OperationId` hay receipt tra cứu tương đương Post/Reverse của SalesDelivery. Với Update, có thể Retrieve theo Id để đối chiếu nhưng phải tính đến thay đổi đồng thời. Với Create mất ACK, việc xem danh sách theo khách/ngày chỉ hỗ trợ điều tra, không chứng minh duy nhất request đã/ chưa tạo đơn. Màn mẫu không tự retry và phải ghi giới hạn này; nếu cần tự phục hồi chắc chắn khi mất ACK, cần backend idempotency bổ sung với contract riêng. Nguồn: [Sales endpoints][sales], [native recovery contract][ux].

## 4. Tiêu chí kiểm chứng

MW-01B/01C cần real HTTP/browser evidence ngoài MSW: hết phiên khi có dòng chưa lưu; login lại đúng account; đổi account ở tab MVC; account bị vô hiệu hóa; thu hồi quyền/kho; CSRF đổi; response đến trễ; stale revision; double-tap; mất ACK sau commit; reload mở lại Draft đã lưu. Bấm Save lúc offline rồi reconnect phải phát sinh **0** Create/Update bị trì hoãn. Với Create mất ACK phải chứng minh UI không gửi lần hai tự động, không ghi nhận đã có idempotency.

Không cache response người dùng bằng service worker trong MVP. Evidence bỏ password, cookies, CSRF token và dữ liệu thật; ghi frontend SHA, backend SHA, browser/device và kết quả thực chạy. Chỉ kiểm chứng mô phỏng không được ghi thành PASS trên điện thoại thật.

## 5. MW-02 — đối chiếu lệnh vòng đời đơn

Confirm, Cancel và Close dùng cùng preflight, account header và CSRF như lưu Draft. Mỗi lệnh cần một lần xác nhận trên bản đã lưu. Bản đang chỉnh sửa hoặc lần lưu đang chờ cần xử lý trước. Khi lệnh đã gửi, khóa chỉnh sửa và các lệnh còn lại của cùng tài khoản/đơn trong tab.

ACK hợp lệ cho phép báo đã thực hiện lệnh, rồi chờ Retrieve revision mới. Khi thiếu ACK hợp lệ hoặc context đã đổi sau dispatch, giữ khóa trong tab và cho người dùng tải lại bản hiện tại. Revision tăng chứng minh revision đã gửi hết hiệu lực và cho phép thao tác mới theo bản server. Trạng thái hiện tại vẫn có thể là kết quả của một thao tác đồng thời khác. Nếu revision chưa tăng hoặc Retrieve lỗi, giữ khóa. Reconnect và xác thực lại chỉ tải dữ liệu, không gửi lại lệnh. Sau reload hoặc đóng trang, lần truy cập mới lấy bản đã lưu từ server.

`SalesOrderPendingDeliveries` khóa riêng Hủy và Đóng của tài khoản và đơn đó trong tab, kể cả khi bản đã đọc trước đó chưa có phiếu giao. Người dùng phải tải bản hiện tại. Retrieve thành công với `HasOpenDeliveries: false` mở lại các lệnh phù hợp kể cả khi revision đơn giữ nguyên. Khi đọc lỗi hoặc phiếu giao vẫn mở, khóa tiếp tục có hiệu lực. Người dùng chủ động gửi lệnh tiếp theo.

## 6. MW-03 — khôi phục bản nhập trên thiết bị thử nghiệm

Bật `VITE_MW03_DRAFT_RECOVERY=true` khi chạy Vite hoặc build live cho thử nghiệm dữ liệu tổng hợp. Artifact ghi `draftRecovery` trong manifest. Bản live mặc định và demo dùng bộ nhớ tab. Sau lần tải mới, chỉ khôi phục khi Bootstrap đã xác nhận lại account, quyền thao tác và quyền đọc danh mục. Cả kho của bản đang nhập và kho của đơn server (nếu có) phải được xác minh. Mở đơn hiện có cần Retrieve hiện hành. Khi revision khác, giữ revision và dữ liệu người dùng đã nhập để đối chiếu. Người dùng chủ động bỏ bản nhập để dùng bản server.

IndexedDB v1 lưu một bản nhập tạo mới cho mỗi tài khoản và một bản nhập riêng cho mỗi ID đơn. Chỉ lưu trường biểu mẫu, revision gốc, bộ đếm dòng, trạng thái đối chiếu và thời hạn. Snapshot rỗng một phần có thể khôi phục nguyên dạng. Các thay đổi ghi đè cần khớp dấu phiên bản của record trong cùng giao dịch IndexedDB. Sau khi bỏ bản nhập hoặc lưu thành công, chỉ giữ khóa định danh và dấu phiên bản để tab cũ không thể tạo lại nội dung đã xóa. Phần nội dung hết hạn sau 24 giờ kể từ lần ghi cục bộ cuối, được loại khi client mở vùng lưu trữ lần sau. Record hỏng hoặc phiên bản không hỗ trợ khóa ghi đơn và báo lỗi thay vì diễn giải dữ liệu không tương thích. Khi không truy cập được storage, bản thử khóa thao tác Lưu nháp để tránh gửi khi chưa kiểm tra được lần gửi trước.

Client ghi dấu chờ đối chiếu trước khi dispatch Create/Update. Nếu chưa thể ghi dấu hoặc phiên thay đổi trước dispatch, không gửi lệnh. ACK hợp lệ hoặc từ chối rõ ràng xử lý dấu này khi tài khoản và ngữ cảnh còn phù hợp. Nếu chưa rõ kết quả, dấu tối thiểu gồm tài khoản, khóa bản nháp, kho và revision đã gửi (Update) vẫn còn sau hết hạn hoặc xóa nội dung. Update có thể bỏ khóa sau khi Retrieve thấy revision lớn hơn và người dùng chọn dùng bản server. Điều này loại khả năng gửi lại cùng revision; kết quả riêng của lần gửi cũ vẫn có thể chưa xác định. Create chưa có receipt đối chiếu nên ô tạo mới của tài khoản trên trình duyệt đó giữ khóa khi chưa rõ kết quả. Các dấu này không là hàng đợi và không sinh request ghi khi mở lại, đăng nhập hoặc reconnect. Confirm/Cancel/Close tiếp tục theo §5.

IndexedDB thuộc origin và browser profile. Thử nghiệm dùng dữ liệu tổng hợp. Xóa dữ liệu website, chế độ riêng tư hoặc cơ chế thu hồi storage của browser có thể làm mất bản cục bộ và dấu đối chiếu. [Các ca nghiệm thu MW-03](../acceptance/MW-03.md).

Mỗi lần gửi mới mang định danh cục bộ riêng trong dấu IndexedDB. ACK hợp lệ hoặc kết quả từ chối chỉ hoàn tất dấu khớp định danh, kể cả khi tab khác đã bỏ nội dung. Nếu IndexedDB lỗi sau ACK, client báo đơn đã được lưu và cho thử hoàn tất thao tác cục bộ. Trong thời gian chờ, `localStorage` giữ riêng ACK tối thiểu theo định danh lần gửi (`Id`, `Revision`, `State`). Client chỉ dùng dấu này khi khớp bản ghi của tài khoản, kho và revision đã xác minh, rồi xóa khi hoàn tất. Nếu cả hai vùng lưu trữ đều lỗi, ACK chỉ còn trong trang đang mở. Thử hoàn tất không gửi Create/Update.

Nếu ghi snapshot thất bại, refresh phiên cùng tài khoản giữ phần nhập mới hơn trong RAM sau khi xác minh lại quyền và kho. Người dùng có thể thử ghi cục bộ với dấu phiên bản gốc. Khi tab khác đã ghi phiên bản mới, thao tác lưu tiếp tục khóa để bảo toàn bản đang giữ ở hai tab. Khi quay lại route của đơn đã có, lần mở mới phải nhận được Retrieve thành công trước khi đọc bản nhập vào editor, kể cả khi query cache còn dữ liệu từ lần mở trước.

Nếu một tab giữ phần nhập chưa ghi được và phát hiện ACK của tab khác, màn hình cho xem phần nhập đang giữ và cho thử hoàn tất ACK riêng. Hoàn tất chỉ dọn dấu lần gửi khớp trong IndexedDB. Tab giữ RAM vẫn ở màn hình hiện tại với Save bị khóa và dấu phiên bản gốc được giữ để tránh ghi đè.

[ux]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/engineering/WHMS-UX-01-SESSION.md
[startup]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Initialization/Startup.cs
[filter]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Common/Authentication/SessionRequestFilter.cs
[status]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Membership/Account/AccountPage.Session.cs
[login]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Membership/Account/AccountPage.cs
[manager]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Common/Authentication/SessionManager.ts
[state]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Common/Authentication/SessionState.ts
[sales]: https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/Modules/Sales/SalesEndpoints.cs
