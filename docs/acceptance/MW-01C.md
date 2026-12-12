# MW-01C — Ghi Draft và phục hồi trong tab

**IMPLEMENTED / LOCAL_VERIFIED / REVIEW PENDING** trong phạm vi Caddy dev HTTPS loopback và dữ liệu tổng hợp. Kiểm chứng tập trung vào G03/G04/G05/G06/G07/G10. Bằng chứng login, routing và Caddy dev đã nghiệm thu ở MW-01B giữ SHA và phạm vi gốc. [Roadmap](../roadmap/ROADMAP.md) · [Ma trận nghiệm thu](ACCEPTANCE_MATRIX.md) · [Closeout MW-01B](MW-01B.md#closeout--2026-12-12).

## Kiểm chứng tích hợp ngày 2026-12-12

Windows 10.0.26300, Node 24.23.0, npm 11.21.3, .NET 10.0.16, Caddy 2.11.2, Vite 8.4.2 và Chromium 160.0.8195.19 tại 390×844. Caddy chuyển tiếp cùng origin tới MyWHMS và Vite. Chromium chạy với chứng chỉ CA nội bộ được bỏ qua lỗi trust. LocalDB 15.0.4382.1 dùng lại database `MyWhmsMobileB_Trial`. Mỗi lần chạy tạo kho, danh mục và đơn tổng hợp riêng; hai tài khoản thường có grant ở hai kho khác nhau của lần chạy. Tài khoản quản trị dùng để chuẩn bị fixture và thu hồi quyền.

| Thành phần | Định danh |
|---|---|
| Client đã chạy tích hợp | `0bb894a3c751847d1c71ad8b95da7e9a8b6ffd5c` |
| Backend chạy trên cổng 5181 | `a4e97dcfbf9cece6e669bac209683628fe7c45a2`, qualification publish dùng lại từ MW-01B |
| SHA-256 DLL của backend đang chạy | `b2c9b5c840043d8dcd33020501f9aa75a1eab29e41b6c0638a98eef8b7418825` |
| SHA-256 manifest publish backend | `1b96a61cafd1b8310adf7b1bc9db624d69fb0d25b135fbd986b5f9fdb3fbc3fe` |
| SHA-256 lockfile | `b0d96fdf3a8187359a064981ff7895403bd58599b0f3d4dfc49875eff68eac44` |
| SHA-256 JSON bằng chứng | `a467a8dfce4175043e9aafc4cdacc68963ab52b9ac1e10a0b4af8a14ee78b71f` |

**10/10 ca PASS** qua [runner](../../tests/integration/mw-01c/README.md). [JSON quan sát từng ca](evidence/mw-01c-runtime.json).

| Ca và gate | Quan sát |
|---|---|
| MW01C-CREATE, G04/G06/G07 | Native login quay lại deep link. Create gửi DTO phẳng với token hiện hành và expected-account. Hai dòng đi qua UI. Quantity nhập `0,125` và giá `9999999999999.999999` được Retrieve thành chuỗi chính xác. ID lớn hơn giới hạn số nguyên an toàn của JavaScript. Trong lúc giữ ACK thật, header bị khóa, dòng vẫn hiển thị và nhấn đúp chỉ phát sinh một Create. |
| MW01C-UPDATE, G04/G06 | Xóa một dòng, sửa số lượng dòng còn lại. Update gửi revision `"1"`; ACK `"2"`. Reload deep link đọc lại đúng LineId và `2.125001`. |
| MW-SAVE-02, G06/G07 | Một Update cạnh tranh đưa revision tới `"3"`. Update cũ bị backend từ chối HTTP 400 `SalesOrderRevisionConflict`. UI giữ số đang nhập và khóa Save. Người dùng xem bản server trước khi chọn bỏ thay đổi. |
| MW01C-READ-ONLY, G04/G06 | Draft có thuế và Draft có đơn vị quy đổi chỉ xem. Retrieve giữ nguyên TaxId/UnitMeasureId gốc. |
| MW01C-G05, G05/G07 | Backend từ chối Create ngoài kho, sai CSRF và thiếu quyền Create. Thu hồi quyền hoặc kho trong lúc nhập làm UI che editor. Cấp lại và xác minh cùng account phục hồi phần đang nhập. |
| MW01C-VALIDATION, G07 | Runner thay CustomerId trên đường chuyển tiếp thành ID tổng hợp không tồn tại. MyWHMS trả `InvalidSalesOrder`; editor giữ input và cho phép bấm lưu tiếp. |
| MW-OFFLINE-01, G07 | Chromium ngoại tuyến trước Save và trở lại online với 0 POST Create/Update phát lại. |
| MW-AUTH-01, G03/G07 | Đồng hồ ticket của host tiến 31 phút và trình duyệt dùng snapshot quá 60 giây để kích hoạt preflight. Phiên hết hạn với 0 write. Login sai account bị từ chối. Login đúng khôi phục editor và người dùng chủ động bấm Save. |
| MW-SAVE-01, G06/G07 | Runner lấy ACK từ backend rồi ngắt phản hồi tới trình duyệt. Retrieve độc lập mở đúng ID đã commit. UI hiện **Chưa rõ kết quả lưu**, giữ khóa Save sau reconnect, tổng cộng một Create. |
| MW-SAVE-03 / MW-AUTH-02, G03/G05/G07 | Giữ ACK thật qua lúc tab MVC chuyển account. Tài khoản mới có form riêng. ACK cũ tới sau khi đổi account, không tạo toast hoặc đổi deep link. |

Truy vấn chỉ đọc vào LocalDB sau run xác nhận đơn tổng hợp `9007199254741003` ở state `1`, revision `"3"`, `ReservationOrderId` null và 0 dòng reservation/ledger cho cặp kho/sản phẩm thử nghiệm. Các fixture và đơn thử vẫn nằm trong database. [Truy vấn tái kiểm tra](../../tests/integration/mw-01c/README.md#đối-chiếu-dữ-liệu-sau-lần-chạy).

## Giới hạn

Create chưa có operation receipt. Danh sách chỉ hỗ trợ điều tra thủ công khi mất ACK. Update có thể xem bản hiện tại theo ID để đối chiếu. Input và khóa do mất ACK thuộc tab còn sống. Kiểm chứng thực thi qua Vite/Caddy dev. Static Caddy artifact, restart toàn môi trường theo quy trình bàn giao (MW-PERSIST-01), rollback, thiết bị thật và chính sách quyền Sales production vẫn **NOT_VERIFIED**. Review, Owner acceptance và Main CI là các mốc riêng.
