# Acceptance matrix — MyWHMS.MobileWeb

Ngày: 2026-12-12. Ma trận theo dõi gate đầy đủ của mẫu tích hợp. Xem phạm vi từng increment trong [MW-01A](MW-01A.md), [MW-BE-01](MW-BE-01.md), [MW-01B](MW-01B.md#closeout--2026-12-12), [MW-01C](MW-01C.md) [MW-01D](MW-01D.md), [MW-02](MW-02.md) và [MW-03](MW-03.md).

Phạm vi sản phẩm: [màn mẫu bán hàng](../product/MOBILE_SALES_MVP.md). Hợp đồng liên quan: [API](../engineering/API_CONTRACT.md), [session và drafts](../engineering/SESSION_AND_DRAFTS.md). Backend tham chiếu: `4609ccafcf424718c17a11169769c552f1392ed1`; phải ghi SHA backend thực tế khi chạy.

## Gate và trường hợp kiểm chứng

| Gate | Bằng chứng cần có | Trạng thái |
|---|---|---|
| **MW-G01 — Toolchain và UI** | Cài từ lockfile, typecheck và build bằng toolchain pin; app mẫu tải được. Dialog/toast React 19, validation và unmount không sinh console error. Mock và API thật có nhãn bằng chứng riêng. | NOT_VERIFIED |
| **MW-G02 — Routing và same origin** | `/m` chuyển đến `/m/`; direct link/reload route đơn hoạt động; asset có base đúng. `/Services/*` và `/Account/*` tới backend; API không bị trả SPA HTML. Cookie/CSRF/redirect hoạt động qua Caddy dev và Caddy phục vụ bản build. Vite trực tiếp chỉ cần kiểm chứng nếu bàn giao như một profile hỗ trợ. Asset không tồn tại trả lỗi thật. | NOT_VERIFIED |
| **MW-G03 — Phiên và bootstrap** | Người chưa đăng nhập nhận luồng login; sau login bootstrap cùng account. Kiểm tra expired/inactive, CSRF sai, account switch trong tab khác, mất mạng lúc preflight. Nội dung cũ không lóe trước bootstrap hoặc xuất hiện cho account khác. Không gửi mutation khi ngữ cảnh bị khóa. | NOT_VERIFIED |
| **MW-G04 — API và precision** | Fixture xác nhận endpoint, casing, envelope và mã lỗi thực; ID vượt giới hạn số nguyên an toàn JS vẫn round-trip chính xác. Quantity/price có tối đa 6 số lẻ, giá trị lớn và dấu phân cách vi được chuẩn hóa theo contract; dữ liệu ngoài giới hạn bị từ chối, không làm tròn ngầm. `null` tổng Draft không biến thành 0. | NOT_VERIFIED |
| **MW-G05 — Quyền và phạm vi kho** | Tài khoản giới hạn quyền chỉ thấy/thao tác kho được cấp. Đổi kho qua payload bị server từ chối khi ngoài scope. Thu hồi quyền sau khi mở form khóa đúng hành vi; gọi thẳng endpoint vẫn bị kiểm tra. Không giả định “Salesperson” tự có quyền hoặc policy “chỉ đơn của tôi”. | NOT_VERIFIED |
| **MW-G06 — Đơn nháp thật** | Tìm khách hàng/sản phẩm, tạo >= 2 dòng, sửa/xóa dòng giữ LineId còn lại, lưu và Retrieve khớp. Update dùng Revision; stale revision không ghi đè. Back/panel giữ editor; mở lại đơn đã lưu sau stop/reopen môi trường vẫn đúng dữ liệu. Không phát sinh reservation/ledger vì lưu Draft. | NOT_VERIFIED |
| **MW-G07 — Lỗi và tiếp tục công việc** | Validation/API lỗi giữ giá trị người dùng. Double tap khi pending chỉ dispatch một lần. Hết phiên trước gửi, mất phản hồi sau dispatch, account switch và quyền bị thu hồi được phân biệt. Known-offline bị chặn trước gửi; mutation không queue/persist/pause để tự gửi lại lúc reconnect. Outcome không rõ không tự retry/replay; người dùng được hướng dẫn đối chiếu. Không tự reset/reseed DB. | NOT_VERIFIED |
| **MW-G08 — Điện thoại và khả năng sử dụng** | Automation ở 360 và 390 CSS px: không cuộn ngang toàn trang, focus/error/Back đúng. Thử riêng Android Chrome và iOS Safari thật: bàn phím số/chữ Việt, safe area, đổi hướng, popup dài, footer, cuộn và tăng cỡ chữ. Bàn phím desktop và tên truy cập của control cũng phải dùng được. Thiết bị chưa thử ghi NOT_VERIFIED. | NOT_VERIFIED |
| **MW-G09 — Tương thích và phát hành** | Artifact định danh bằng client SHA, manifest và backend contract version. API không tương thích dẫn tới màn lỗi rõ, không chạy mutation. Thử đổi artifact và rollback, refresh route, cache của HTML/asset và tab còn mở; xác nhận thao tác không dùng lẫn cấu hình/release. Ghi rõ đây là local/staging hay target host. | NOT_VERIFIED |
| **MW-G10 — Evidence và nghiệm thu** | Hồ sơ liệt kê các SHA, toolchain, dataset, account/warehouse scope, lệnh, kết quả, giới hạn và liên kết bằng chứng đã loại secret. Review/CI/laptop/thiết bị thật/Owner acceptance được phân biệt. Mỗi claim PASS truy được về lần chạy, không gắn kết quả mock hoặc SHA cũ thành integration PASS. | NOT_VERIFIED |

## Các ca trọng yếu cần định danh riêng

Các ca dưới đây bổ sung tiêu chí cho gate, không yêu cầu chạy mọi suite lịch sử của backend sau mỗi thay đổi UI.

| Case | Gate | Kỳ vọng |
|---|---|---|
| `MW-AUTH-01` | G03/G07 | Đã biết phiên hết trước Save: chặn dispatch. Nếu phiên/quyền đổi giữa preflight và request, server từ chối trước business action; không đòi client dự đoán mọi thay đổi. Re-auth cùng account giữ editor, lấy lại CSRF và quyền; Save tiếp theo do người dùng chủ động. |
| `MW-AUTH-02` | G03/G05 | Account B đăng nhập ở tab khác khi A đang sửa: che form/cache A; B không đọc hay gửi dữ liệu A; account gốc chỉ được tiếp tục sau kiểm tra quyền mới. |
| `MW-SAVE-01` | G06/G07 | Server commit Create nhưng response bị mất: UI hiển thị outcome chưa rõ; không tự gửi Create lần hai. Nếu không thể xác định duy nhất bản ghi, ghi nhận giới hạn và giữ thao tác retry bị khóa cho tới đối chiếu rõ. |
| `MW-SAVE-02` | G06 | Hai editor sửa cùng đơn: editor cũ nhận conflict, giữ phần đang nhập; không tự lấy Revision mới rồi ghi đè. Reload có cảnh báo mất thay đổi. |
| `MW-SAVE-03` | G06/G07 | Khi `saving`, header/dòng bị khóa sửa nhưng vẫn thấy giá trị; ACK không xóa input mới vì không nhận edit mới trong khoảng này. ACK tới sau account/context generation đổi không tạo toast, điều hướng hoặc gán ID/revision vào editor của context mới. |
| `MW-OFFLINE-01` | G07 | Mất mạng đã biết trước Save: không dispatch hoặc tạo paused mutation. Reconnect không tự Create/Update. Cấu hình dự kiến `retry: false`, `networkMode: 'always'` và offline guard phải được kiểm chứng cùng nhau; `retry: false` riêng lẻ không đủ bằng chứng. Mất mạng sau dispatch vẫn là `OutcomeUnknown`. |
| `MW-SCOPE-01` | G05 | Kho đang chọn bị thu hồi: cập nhật lựa chọn hiện hành nhưng không tự chuyển toàn bộ đơn sang kho khác; nội dung bị khóa theo contract. |
| `MW-INPUT-01` | G04/G08 | Nhập `0,125` trong UI vi và giá nhiều chữ số, sửa lại trước Save: payload decimal chuẩn và Retrieve giữ chính xác; nhập âm/zero quantity/quá scale trả lỗi rõ. |
| `MW-NAV-01` | G02/G06/G08 | Mở panel sản phẩm, cuộn/tìm kiếm, chọn rồi Back: không mất form hoặc chuyển nhầm đơn. Reload link sâu tải đúng ID từ server; phần chưa lưu không được tuyên bố đã khôi phục. |
| `MW-PERSIST-01` | G06 | Save đơn, ghi ID/revision, dừng host, mở lại cùng workspace, đăng nhập và Retrieve: cùng đơn/dòng; không dùng seed để tái tạo bằng chứng. |

## Ánh xạ increment

| Increment | Phạm vi bằng chứng chính |
|---|---|
| MW-00 | DOCUMENTED cho bộ hồ sơ; không có runtime PASS. |
| MW-01A | **OWNER_ACCEPTED / CLOSED** trong phạm vi demo; MW-G01, phần mô phỏng của G04/G06/G07/G08 và routing Vite của G02. [Closeout và provenance](MW-01A.md#closeout--2026-12-12). Bằng chứng API thật thuộc các increment tích hợp. |
| MW-BE-01 | **OWNER_ACCEPTED / MERGED**, LOCAL_VERIFIED cho backend trial, PR CI và Main CI VERIFIED. Có bằng chứng backend cho một phần G03/G04/G05/G10. [Receipt](MW-BE-01.md). |
| MW-01B | **OWNER_ACCEPTED / CLOSED**; LOCAL_VERIFIED cho profile Caddy dev/read integration và CI_VERIFIED cho frontend (PR/Main). G02/G03/G04/G05/G10 trong phạm vi đọc; 14/14 ca runtime tổng hợp, F03-01/F03-02 VERIFIED FIXED. [Closeout](MW-01B.md#closeout--2026-12-12). Ghi thật, static artifact, thiết bị thật và production Sales policy chưa được nghiệm thu. |
| MW-01C | **OWNER_ACCEPTED / CLOSED**; LOCAL_VERIFIED cho 10/10 ca real integration Caddy dev và CI_VERIFIED (PR/Main) cho frontend; F04-01/F04-02 VERIFIED FIXED, 5/5 live fixture sau fix. Chỉ nghiệm thu phần áp dụng của G03/G04/G05/G06/G07/G10. Real integration và fixture regression giữ SHA riêng. Static artifact, stop/reopen, rollback, thiết bị thật và production Sales policy còn NOT_VERIFIED. [Closeout](MW-01C.md#closeout--2026-12-12). |
| MW-01D | **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED**; LOCAL_VERIFIED cho phần G02/G09 trên Caddy tĩnh Windows loopback và Chromium 360/390 của G08. Smoke G03/G04/G06/G07, gồm `MW-PERSIST-01`; G10 giữ riêng 12/12 ca ban đầu và 8/8 requalification F05-01/F05-02 VERIFIED FIXED. [Closeout](MW-01D.md#closeout--2026-12-12). Thiết bị thật, trust trên thiết bị, target host và production Sales authorization còn `NOT_VERIFIED`. |
| MW-02 | **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED**; LOCAL_VERIFIED cho 8/8 ca gốc và 10/10 requalification Caddy dev HTTPS/LocalDB (gồm F06-01/F06-02 VERIFIED FIXED), phần áp dụng G03/G04/G05/G06/G07/G08/G10. [Closeout](MW-02.md#closeout--2026-12-13). Thiết bị thật, CA trust, target host và production Sales authorization còn NOT_VERIFIED. |
| MW-03 | **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED**; LOCAL_VERIFIED cho khôi phục IndexedDB opt-in với dữ liệu tổng hợp: 5/5 ca gốc, 8/8 và 9/9 requalification Caddy dev HTTPS/LocalDB, F07-01–F07-04 VERIFIED FIXED; PR/Main CI PASS gồm 15/15 MW-03 Chromium fixture. Giữ SHA từng lượt theo [closeout](MW-03.md#closeout--2026-12-13). Thiết bị thật, CA trust, OS tab eviction, target host và production Sales authorization còn NOT_VERIFIED. |

MW-G10 áp dụng cho mọi increment; evidence mock, local, CI, thiết bị và target host vẫn giữ nhãn riêng.

## Quy tắc bằng chứng

Mỗi hồ sơ thực thi ghi `clientTestedSha`, `backendTestedSha`, profile (mock/Vite/Caddy), phiên bản toolchain, browser/OS/thiết bị, thời gian, dataset không production, gate/case, lệnh hoặc bước thao tác, expected/actual và artifact. Không ghi cookie, password, token hay dữ liệu khách hàng thật vào log/screenshot. Kết quả ban đầu phải đối chiếu với [baseline và khoảng trống API](../engineering/API_CONTRACT.md), không suy luận rằng backend mới đã được triển khai.

Các trạng thái dùng riêng: `DOCUMENTED`, `NOT_VERIFIED`, `LOCAL_VERIFIED`, `CI_VERIFIED`, `DEVICE_VERIFIED`, `TARGET_HOST_VERIFIED`, `OWNER_ACCEPTED`, `BLOCKED`, `FAIL`. `DEVICE_VERIFIED` phải nêu thiết bị/browser; một thiết bị không đại diện cho mọi nền tảng. `TARGET_HOST_VERIFIED` không được dùng cho localhost. Owner acceptance không sửa lại SHA hoặc loại bằng chứng gốc.

Trước mỗi increment, lập impact plan ngắn: delta, gate chịu ảnh hưởng, bằng chứng dùng lại với SHA gốc và lý do phạm vi còn hợp lệ. Chạy lại phần chịu ảnh hưởng; mở rộng khi không chặn được rủi ro bằng phạm vi đã chọn. Ví dụ thay routing cần MW-G02/G03 và deep-link smoke, thay numeric adapter cần MW-G04/G06; không tự động chạy full historical backend suite.

## Điều kiện kết thúc màn mẫu

Màn mẫu tích hợp chỉ hoàn thành khi các gate liên quan tới profile bàn giao đã đạt bằng chứng thực tế, các lỗi chặn đã xử lý và Owner chấp nhận phạm vi. Chứng cứ local Caddy chứng minh mô hình triển khai trên laptop; production cần target-host evidence và quyết định vận hành riêng. Confirm/Cancel/Close đã được nghiệm thu riêng trong MW-02 với dữ liệu tổng hợp, không gán PASS cho profile static/production mới. MW-03 chỉ nghiệm thu khôi phục IndexedDB opt-in trên profile thử nghiệm đã duyệt, không phải đồng bộ offline. PWA, ghi offline, native packaging và rollout production vẫn ngoài phạm vi.
