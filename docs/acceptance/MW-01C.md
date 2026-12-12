# MW-01C — Ghi Draft và phục hồi trong tab

**OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** trong phạm vi Caddy dev HTTPS loopback và dữ liệu tổng hợp. Kiểm chứng tập trung vào G03/G04/G05/G06/G07/G10. Bằng chứng login, routing và Caddy dev đã nghiệm thu ở MW-01B giữ SHA và phạm vi gốc. [Roadmap](../roadmap/ROADMAP.md) · [Ma trận nghiệm thu](ACCEPTANCE_MATRIX.md) · [Closeout MW-01B](MW-01B.md#closeout--2026-12-12).

## Kiểm chứng tích hợp ngày 2026-12-12

Windows 10.0.26300, Node 24.23.0, npm 11.21.3, .NET 10.0.16, Caddy 2.11.2, Vite 8.4.2 và Chromium 160.0.8195.19 tại 390×844. Caddy chuyển tiếp cùng origin tới MyWHMS và Vite. Chromium chạy với chứng chỉ CA nội bộ được bỏ qua lỗi trust. LocalDB 15.0.4382.1 dùng lại database `MyWhmsMobileB_Trial`. Mỗi lần chạy tạo kho, danh mục và đơn tổng hợp riêng; hai tài khoản thường có grant ở hai kho khác nhau của lần chạy. Tài khoản quản trị dùng để chuẩn bị fixture và thu hồi quyền.

| Thành phần | Định danh |
|---|---|
| Client đã chạy tích hợp | `fe62e5cf354cf166de5f8c5ea47499f6dcfcfdb1` |
| Backend chạy trên cổng 5181 | `a4e97dcfbf9cece6e669bac209683628fe7c45a2`, qualification publish dùng lại từ MW-01B |
| SHA-256 DLL của backend đang chạy | `b2c9b5c840043d8dcd33020501f9aa75a1eab29e41b6c0638a98eef8b7418825` |
| SHA-256 manifest publish backend | `1b96a61cafd1b8310adf7b1bc9db624d69fb0d25b135fbd986b5f9fdb3fbc3fe` |
| SHA-256 lockfile | `b0d96fdf3a8187359a064981ff7895403bd58599b0f3d4dfc49875eff68eac44` |
| SHA-256 JSON bằng chứng | `5e3c76d8dd3e1e518ccec939a135eac71cff0069926a098006e8ac28a7ada1b3` |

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

Truy vấn chỉ đọc vào LocalDB sau run xác nhận đơn tổng hợp `9007199254741008` ở state `1`, revision `"3"`, `ReservationOrderId` null và 0 dòng reservation/ledger cho cặp kho/sản phẩm thử nghiệm. Các fixture và đơn thử vẫn nằm trong database. [Truy vấn tái kiểm tra](../../tests/integration/mw-01c/README.md#đối-chiếu-dữ-liệu-sau-lần-chạy).

## Build và hồi quy

Typecheck, lint, 37/37 unit, 14/14 Chromium demo và 2/2 Chromium live fixture PASS trên `fe62e5cf354cf166de5f8c5ea47499f6dcfcfdb1`. `npm run build` và `npm run build:demo` PASS với checkout sạch tại cùng SHA. Vite cảnh báo bundle chính khoảng 525 kB sau minify. Manifest SHA-256 là `e0da33f41581fc4525b45125c2a9021d9729ce265c20172e96bdecd7e3983b36` (live) và `6d47e7e907b682c68fe5b3ea64c7a27d46a2d8d0c44c45504437899aec86312d` (demo).

## Giới hạn

Create chưa có operation receipt. Danh sách chỉ hỗ trợ điều tra thủ công khi mất ACK. Update có thể xem bản hiện tại theo ID để đối chiếu. Input và khóa do mất ACK thuộc tab còn sống. Kiểm chứng thực thi qua Vite/Caddy dev. Static Caddy artifact, restart toàn môi trường theo quy trình bàn giao (MW-PERSIST-01), rollback, thiết bị thật và chính sách quyền Sales production vẫn **NOT_VERIFIED**. Review, Owner acceptance và Main CI là các mốc riêng.

## Sửa theo review vòng 1

**F04-01.** Màn chi tiết chỉ xem có phần **Bản nhập trong tab** để đối chiếu input, revision và trạng thái lưu với bản server. Phần này chỉ hiện cho tài khoản gốc khi quyền hiện hành và cả hai kho còn hợp lệ. Bỏ bản nhập cần xác nhận. Nếu kết quả lần lưu trước chưa rõ, khóa gửi lại vẫn được giữ. Ba ca Chromium live fixture tái hiện việc mất đường truy cập ở HEAD được review `17e669402221998bb90a6c123a6dec04edb0cb0f` và PASS tại `039299300b7d98d3a1efaf34be95154f5262340b`. Các ca kiểm tra input đang sửa, xung đột revision, mất ACK, che dữ liệu khi đổi tài khoản hoặc thu hồi quyền/kho và 0 write mới sau khi đơn chuyển sang chỉ xem. Fixture mô phỏng phản hồi backend qua HTTP. [Finding F04-01](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4#discussion_r4898121134) · [Ca hồi quy](../../tests/browser/mobile-live.spec.ts).

**F04-02.** Đã tính lại SHA-256 từ blob JSON đã commit và đối chiếu với bytes trong checkout. Bảng định danh ở trên ghi digest đủ 64 ký tự. JSON vẫn nguyên bytes và tiếp tục ghi client `fe62e5cf354cf166de5f8c5ea47499f6dcfcfdb1` cùng backend của lần chạy Caddy dev gốc. [Finding F04-02](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4#discussion_r4898121137).

Trên client `039299300b7d98d3a1efaf34be95154f5262340b`, typecheck, lint, 37/37 unit, 14/14 Chromium demo, 5/5 Chromium live fixture và hai build đều PASS. Manifest SHA-256 là `d545de603a9b2d04c3c37f3eb8f21d11306713c99efcd5c75d07b486cf0a5099` (live) và `791e4ad4ddc0db0328c5b969a6c62b6bba2e351e385319bec32b1ce07123225b` (demo). Vite cảnh báo bundle chính khoảng 526 kB sau minify.

## Closeout — 2026-12-12

**MW-01C: OWNER_ACCEPTED / CLOSED**, trong phạm vi Draft writes và recovery trong tab, dữ liệu tổng hợp trên laptop với Caddy dev HTTPS loopback. Owner phê duyệt merge [PR #4](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4) tại HEAD chính xác `9252dd39653ea1442e13a1b1ae3d7d6658c1269b` và closeout trong phạm vi đã triển khai. [Owner acceptance](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4#issuecomment-7650756171) · [Review vòng 1](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4#pullrequestreview-6312410618) · [Review vòng 2](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4#pullrequestreview-6312454595).

F04-01 (đường recovery khi đơn chuyển read-only) và F04-02 (checksum evidence) **VERIFIED FIXED**, cả hai review threads đã resolve. Không còn finding chặn merge trong phạm vi review. Reviewer kiểm tra source, raw CI logs, regression tests và độc lập tính SHA-256 trên 4.339 bytes JSON đã commit, khớp `5e3c76d8dd3e1e518ccec939a135eac71cff0069926a098006e8ac28a7ada1b3`; JSON không đổi so với vòng 1. Reviewer không trực tiếp chạy lại laptop hoặc tái tính hash publish/build backend.

| Bằng chứng | SHA thực tế | Kết quả và giới hạn |
|---|---|---|
| Backend qualification / Main CI | `a4e97dcfbf9cece6e669bac209683628fe7c45a2` | Reuse artifact và backend qualification MW-BE-01/MW-01B; giữ [receipt backend](MW-BE-01.md) và [provenance publish](MW-01B.md). |
| Client real integration / LocalDB | `fe62e5cf354cf166de5f8c5ea47499f6dcfcfdb1` | 10/10 ca Caddy dev với backend trên, 37/37 unit, 14/14 demo, 2/2 live fixture, typecheck/lint và hai build theo hồ sơ local. [JSON](evidence/mw-01c-runtime.json) · [Runner](../../tests/integration/mw-01c/README.md). |
| Client incremental requalification F04-01 | `039299300b7d98d3a1efaf34be95154f5262340b` | Theo hồ sơ local: 37/37 unit, 14/14 demo, 5/5 live fixture (3 ca mới), typecheck/lint/hai build. Fixture HTTP, không phải real integration rerun. |
| Reviewed / Owner-approved PR HEAD | `9252dd39653ea1442e13a1b1ae3d7d6658c1269b` | Review vòng 2; delta từ 03929930 chỉ receipt Markdown. |
| PR CI merge candidate | `c05ce1d55f0013f4ecf691da01483c9d9a248d9e` | [Run 48964191225](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48964191225), validate job 150600106673 PASS; log checkout candidate của approved HEAD vào base d6dfc7f413af7062e431e8e0ecc1f09b0246b02e; 37/37 unit, 14/14 demo, 5/5 live fixture, npm ci/typecheck/lint/hai build PASS. |
| Merge commit / Main CI | `02cc8553fc9fd772f0a91aa014d3ff5959ea35b8` | [Run 48968847082](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48968847082), validate job 150614802011 PASS; raw logs xác nhận checkout đúng SHA, 37/37 unit, 14/14 demo, 5/5 live fixture, npm ci/typecheck/lint/hai build PASS. |

So sánh final PR HEAD với merge commit: không có file delta. Incremental requalification giữ evidence gốc cho phần không đổi (transport, backend, fixture host, LocalDB, precision, Create/Update và các kiểm tra nghiệp vụ gốc); phần recovery view/permission checks bị ảnh hưởng được kiểm chứng bằng 3 regression fixtures bổ sung. Không tuyên bố 10/10 real integration đã chạy trên approved HEAD hoặc merge commit. Commit closeout chỉ đồng bộ Markdown; không thay runtime, toolchain, runner, tests hay bytes evidence.

**Phạm vi chấp nhận:** Create/Update/Retrieve Draft thật theo contract mobile-v1, precision string, revision conflict, read-only restrictions, khóa ghi và bảo toàn input trong tab khi lỗi, hết phiên, đổi tài khoản hoặc mất ACK; không tự replay/queue writes, không có reservation/ledger trong ca LocalDB đã đối chiếu. G03/G04/G05/G06/G07/G10 chỉ nghiệm thu phần áp dụng của increment, không chuyển toàn bộ gate thành PASS. Create chưa có operation receipt; input và unknown-save lock không bền qua reload hoặc tab eviction. Static Caddy artifact, CA trust trên thiết bị, stop/reopen toàn môi trường (MW-PERSIST-01), release/rollback, Android/iOS thật và production Sales policy tiếp tục **NOT_VERIFIED**. Không phê duyệt production rollout.

**Tiếp theo:** MW-01D — static artifact, Caddy trial, stop/reopen, release/rollback và thiết bị theo [roadmap](../roadmap/ROADMAP.md). Lập impact plan và PR riêng; giữ dữ liệu thử và evidence đã nghiệm thu.
