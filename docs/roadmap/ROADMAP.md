# Roadmap MyWHMS.MobileWeb

Baseline hồ sơ **2026-12-12**. Backend khảo sát tại `4609ccafcf424718c17a11169769c552f1392ed1`. MW-00 đã ghi nhận kiến trúc. MW-01A đã **OWNER_ACCEPTED / CLOSED** trong phạm vi demo, MW-BE-01 đã **MERGED / MAIN CI VERIFIED**. MW-01B và MW-01C đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** trong phạm vi đọc, ghi Draft qua Caddy dev và recovery trong tab. MW-01D đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** trong phạm vi Caddy tĩnh trên Windows loopback. [Hồ sơ MW-01A](../acceptance/MW-01A.md) · [Hồ sơ MW-01B](../acceptance/MW-01B.md) · [Hồ sơ MW-01C](../acceptance/MW-01C.md) · [Hồ sơ MW-01D](../acceptance/MW-01D.md). MW-02 đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** trong phạm vi Confirm, Cancel và Close với dữ liệu tổng hợp qua Caddy dev/LocalDB. [Hồ sơ MW-02](../acceptance/MW-02.md#closeout--2026-12-13). MW-03 đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** cho khôi phục bản nhập IndexedDB opt-in với dữ liệu tổng hợp. [Hồ sơ MW-03](../acceptance/MW-03.md#closeout--2026-12-13).

## Mục tiêu sử dụng đầu tiên

Trên browser mobile, tài khoản thử có quyền phù hợp mở `/m/`, đăng nhập MyWHMS, chọn kho/khách hàng/sản phẩm, nhập và sửa dòng đơn, lưu Draft rồi mở lại đúng dữ liệu. Dừng/mở lại backend và client vẫn đọc bản đã lưu từ cùng workspace, không reseed. Mặc định dữ liệu chưa lưu được bảo toàn trong trang còn sống; MW-03 đã nghiệm thu khôi phục IndexedDB opt-in trên profile dữ liệu tổng hợp, theo [session contract](../engineering/SESSION_AND_DRAFTS.md).

| Increment | Đầu ra xem được | Phụ thuộc | Gate trọng tâm |
|---|---|---|---|
| **MW-00** | Tài liệu kiến trúc, API/session, laptop, roadmap, acceptance và hướng dẫn agent được commit | Hai Owner decisions | Kiểm tra tài liệu; không runtime PASS |
| **MW-01A** (CLOSED) | UI mẫu độc lập: list/new/detail, popup lookup, editor; fixture rõ nhãn; toolchain/lockfile/CI tối thiểu | MW-00 | MW-G01, phần mô phỏng của G04/G06/G07/G08 |
| **MW-BE-01** (OWNER_ACCEPTED / MERGED / MAIN CI VERIFIED) | Backend companion: bootstrap JSON versioned, lookup/projection và permission mapping đã xác định; tài liệu backend đồng bộ | MW-00; PR riêng trong MyWHMS | MW-G03/G04/G05, regression backend liên quan |
| **MW-01B** (CLOSED, Main CI PASS) | Client đăng nhập, bootstrap và tra cứu dữ liệu thật qua cùng origin; Caddy dev profile | MW-01A + MW-BE-01 | MW-G02/G03/G04/G05, account cache |
| **MW-01C** (CLOSED, Main CI PASS) | Create/Update/Retrieve Draft thật, xử lý xung đột phiên bản, chưa rõ kết quả lưu và hết phiên | MW-01B | MW-G04/G05/G06/G07 và phần phiên ghi của G03 |
| **MW-01D** (CLOSED, Main CI PASS) | Static artifact, Caddy trial, release/rollback và stop/reopen đã nghiệm thu trong phạm vi laptop Windows loopback; thiết bị thật và target host còn NOT_VERIFIED. | MW-01C | MW-G02/G08/G09/G10 cùng smoke tích hợp |
| **MW-02** (CLOSED, Main CI PASS) | Confirm, Cancel và Close đơn bán trên API hiện có, dùng dữ liệu tổng hợp | MW-01D + [OWN-MW-04](../decisions/OWNER_DECISIONS.md) | [Ca MW-02](../acceptance/MW-02.md) cho reservation, concurrency, quyền và recovery |
| **MW-03** (CLOSED, Main CI PASS) | Khôi phục bản nhập từ IndexedDB sau tải lại hoặc mở lại trang với dữ liệu tổng hợp | MW-02 + [OWN-MW-05](../decisions/OWNER_DECISIONS.md) | [Ca MW-03](../acceptance/MW-03.md) cho xác minh phiên/kho, hết hạn, revision, nhiều tab và khóa mất ACK |

Thử nghiệm MW-02 và MW-03 dùng quyền Warehouse hiện hành. PWA, đồng bộ offline, các nghiệp vụ field sales, vai trò Sales riêng và rollout production cần quyết định riêng.

MW-G10 theo dõi bằng chứng của từng increment. Phạm vi rà soát MW-00 được ghi trong [hồ sơ MW-00](../acceptance/MW-00.md).

## MW-01A — foundation và UI mô phỏng

**Closeout 2026-12-12:** Owner chấp nhận phạm vi demo tại PR #2 HEAD `d7da81ab8a379d72181613b574afad29b0d8282f`; main CI PASS tại merge commit `2e2820ed73f0d7746d157dcb2ace0febe1e48c67`. F02-01/F02-02 VERIFIED FIXED. [Hồ sơ closeout](../acceptance/MW-01A.md#closeout--2026-12-12). Sau MW-BE-01, mốc tiếp theo là MW-01B; không tự mở rộng phạm vi hoặc sửa backend.

Ứng dụng MW-01A gồm shell dưới `/m/`, locale vi/en, danh sách đơn, tra cứu dạng popup và editor Draft. Bản demo có fixture với hai tài khoản và các tình huống tải/lỗi/forbidden/expired/unknown outcome. [Kế hoạch triển khai](../superpowers/plans/2026-12-12-mobile-foundation.md) · [Hồ sơ kiểm chứng](../acceptance/MW-01A.md).

Đầu ra nghiệm thu là chạy được một luồng UI cụ thể và kiểm chứng các hành vi client đã chọn. Chưa chứng minh security backend, lưu SQL, production deployment hoặc người dùng Sales thật.

## MW-BE-01 — hợp đồng tích hợp backend

**2026-12-12.** Owner phê duyệt [MyWHMS PR #37](https://github.com/chung6a8m/MyWHMS/pull/37) tại HEAD `cb902cd407144ff17666e4404b65ea8908c8bf04`. Backend companion có Main CI PASS tại merge `a4e97dcfbf9cece6e669bac209683628fe7c45a2`. Phạm vi là các tài khoản và dữ liệu tổng hợp. [Hồ sơ nghiệm thu](../acceptance/MW-BE-01.md) · [Hợp đồng backend](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/docs/engineering/MW-BE-01-MOBILE-API.md).

Phải có task/PR riêng ở MyWHMS khi được giao thực hiện. Hồ sơ này không sửa backend hoặc cấp quyền triển khai vào repo đó.

1. Re-read baseline hiện hành; lập delta với SHA khảo sát và xác nhận API/session/permissions.
2. Thêm `GET /Services/Mobile/V1/Bootstrap` theo [API contract](../engineering/API_CONTRACT.md); auth, account binding, no-store, CSRF issuance và version negotiation được kiểm chứng.
3. Chọn và kiểm chứng đường lookup read-only: shape, pagination/search, điều kiện sản phẩm vật lý/đơn vị cơ sở và field exposure theo nghiệp vụ hiện có. Chỉ thêm projection khi API hiện hữu không đáp ứng; không tự thêm chính sách active/inactive cho danh mục hoặc copy nghiệp vụ vào controller mới.
4. Lập ma trận effective permissions cho tài khoản mẫu, gồm endpoint ngoài UI. Không cấp các quyền Warehouse/MasterData rộng rồi gọi đó là vai trò Sales được cô lập.
5. Nếu mục tiêu là người dùng Sales thật, hoàn thành policy quyền Sales và phạm vi dữ liệu trong backend trước rollout; nếu chỉ tài khoản thử, giữ giới hạn đó trong acceptance. Không tự tạo quy tắc ownership theo nhân viên.
6. Đồng bộ kiến trúc backend đang ghi “No separate SPA”, source mapping và hợp đồng version mới. Kiểm chứng native MVC/session vẫn hoạt động.

Không cần BFF/JWT để thực hiện companion này. HTTPS/forwarded-header profile phải được xác định khi chuẩn bị Caddy dev; nếu trial manager thiếu cấu hình cần thiết, sửa bằng một phần việc backend có provenance, không sửa release thủ công.

## MW-01B — session và read integration

**Closeout 2026-12-12:** Owner phê duyệt [PR #3](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/3) tại HEAD `6d995a953af72ad0f492167edc937fddecdb1fd0`; Main CI PASS tại merge `97726cfeeb664db36c646642a3e54daa24329889`. F03-01/F03-02 VERIFIED FIXED. Local integration 14/14 ca tại client `cab23398b33f09194d0f4473c4aa2977def4c4f1` với backend `a4e97dcfbf9cece6e669bac209683628fe7c45a2`; delta tới HEAD chỉ tài liệu/evidence. [Closeout và giới hạn](../acceptance/MW-01B.md#closeout--2026-12-12). Không mở rộng sang ghi thật, static artifact, thiết bị thật hoặc rollout.

Profile live dùng transport `mobile-v1` cùng origin qua Caddy và giữ chính xác DTO chuỗi. Người dùng đăng nhập qua MVC, xem danh sách/chi tiết đơn và thử tra cứu kho/khách hàng/sản phẩm trong màn xem trước. Màn demo chạy bằng lệnh riêng. Lưu Draft thật thuộc MW-01C. [Hồ sơ kiểm chứng MW-01B](../acceptance/MW-01B.md) · [Caddy dev](../engineering/DEPLOYMENT.md#4-hai-profile-dev-trên-laptop).

## MW-01C — lưu Draft và phục hồi

**Closeout 2026-12-12:** Owner phê duyệt [PR #4](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/4) tại HEAD `9252dd39653ea1442e13a1b1ae3d7d6658c1269b`; Main CI PASS tại merge `02cc8553fc9fd772f0a91aa014d3ff5959ea35b8`. F04-01/F04-02 VERIFIED FIXED. Local real integration 10/10 tại client `fe62e5cf354cf166de5f8c5ea47499f6dcfcfdb1` với backend `a4e97dcfbf9cece6e669bac209683628fe7c45a2`; local hồi quy fixture sau fix tại `039299300b7d98d3a1efaf34be95154f5262340b` (5/5 live fixture, gồm 3 ca mới). Không gán real integration PASS cho HEAD mới. [Hồ sơ closeout](../acceptance/MW-01C.md#closeout--2026-12-12). Tiếp theo MW-01D, không tự mở rộng sang Confirm, durable offline drafts hoặc rollout.

Client gửi Create/Update theo DTO phẳng, khóa editor khi đang lưu và giữ input trong tab theo account và ID đơn. Sau ACK hợp lệ, màn chi tiết lấy bản server qua Retrieve. Khi xung đột revision, người dùng xem bản hiện tại và quyết định có bỏ phần đang nhập để dùng bản server hay không. Khi mất ACK, client giữ trạng thái **Chưa rõ kết quả lưu** và khóa gửi lại trong tab. Với Create, danh sách chỉ hỗ trợ đối chiếu thủ công vì API chưa có định danh cho lần lưu. [API](../engineering/API_CONTRACT.md#3-adapter-lỗi-và-tương-thích) · [Bằng chứng MW-01C](../acceptance/MW-01C.md).

Đơn có thuế hoặc đơn vị ngoài phạm vi mẫu chỉ xem. Tổng chưa được backend chốt hiển thị **Chưa chốt**. Confirm và reservation thuộc MW-02.

## MW-01D — bản build và closeout mẫu

**Closeout 2026-12-12:** Owner phê duyệt [PR #5](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/5) tại HEAD `fd6235bfaeac0e4a1188a7e3f5cac772b002ca15`; Main CI PASS tại merge `1d2d3b9a7ecc7ca10300f3b61c31e35d73525348`. F05-01/F05-02 VERIFIED FIXED. Local trial ban đầu 12/12 và requalification 8/8 giữ riêng artifact A/B và SHA thực thi; [hồ sơ closeout](../acceptance/MW-01D.md#closeout--2026-12-12). Không gán local runtime PASS cho merge commit.

Đã bàn giao Caddyfile trial, manifest có checksum từng file và launcher activate/serve. Caddy 2.11.2 đã validate và chạy routing matrix HTTP/HTTPS loopback. Đổi release vẫn tải được lazy chunk của tab cũ và giữ input qua rollback. Sau khi dừng/mở lại Caddy và MyWHMS trên cùng LocalDB, Draft đã lưu được Retrieve chính xác. Chromium đã chạy 360 và 390 CSS px. [Kết quả và định danh artifact](../acceptance/MW-01D.md).

Thiết bị Android Chrome/iOS Safari, trust trên thiết bị, target host và production Sales authorization còn NOT_VERIFIED. Receipt giữ riêng SHA đã thực thi và SHA được review/merge. Quyết định đưa vào sử dụng thật thuộc phạm vi Owner riêng. [Acceptance](../acceptance/ACCEPTANCE_MATRIX.md) · [Ca thiết bị](../../tests/integration/mw-01d/README.md#kiểm-tra-thiết-bị-thật).

## MW-02 — vòng đời đơn bán đã lưu

**Closeout 2026-12-13:** Owner phê duyệt [PR #6](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/6) tại HEAD `18c5b7fd43fb9528a023d6b11ea498ea95bdbb88`; Main CI PASS tại merge `68f6170ebe75eb8b5092cde734efd94e15dba904`. F06-01/F06-02 VERIFIED FIXED. Local Caddy dev/LocalDB 8/8 ca gốc và 10/10 ca requalification tại `f1ad746af335aa8c48f012420c918ec6e432442a`, cùng backend `a4e97dcfbf9cece6e669bac209683628fe7c45a2`; giữ SHA gốc theo [closeout](../acceptance/MW-02.md#closeout--2026-12-13). Confirm giữ hàng; Cancel/Close giải phóng lượng giữ còn lại, đối chiếu revision và phiếu giao, xử lý lỗi nghiệp vụ rõ ràng và khóa kết quả chưa rõ trong tab. Không tự retry/replay. Production Sales authorization, thiết bị thật/CA trust và target host chưa kiểm chứng. MW-03 đã được nghiệm thu riêng, xem dưới đây.

## MW-03 — khôi phục bản nhập opt-in

**Closeout 2026-12-13:** Owner phê duyệt [PR #7](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/7) tại HEAD `5a0b73234549e30a34633d306b4eba42766487ea`; Main CI PASS tại merge `32cd507c2a69487083fd0c526f9545fdfe651cb6`. F07-01–F07-04 VERIFIED FIXED. Local Caddy dev/LocalDB 5/5 ca gốc, 8/8 và 9/9 requalification tại các SHA giữ riêng theo [closeout](../acceptance/MW-03.md#closeout--2026-12-13); PR/Main CI 15/15 MW-03 fixture. Khôi phục theo account, quyền/kho, revision, hết hạn/xóa, khóa khi chưa rõ kết quả ghi, bảo toàn phần nhập mới hơn, không tự replay. Chỉ bật thử với dữ liệu tổng hợp. Thiết bị thật, CA trust, OS tab eviction, target host và production Sales authorization chưa kiểm chứng; PWA, đồng bộ offline, field sales và rollout production cần quyết định riêng.

## Nguyên tắc giao việc

Một PR có đầu ra nhỏ và kiểm chứng độc lập. Reuse backend/LocalDB/dependencies khi phù hợp; không yêu cầu mọi increment chạy lại toàn bộ lịch sử MyWHMS. Sau mỗi increment cập nhật roadmap, source/contract mapping và gate thực tế, không chỉ đánh dấu checklist đã viết code.
