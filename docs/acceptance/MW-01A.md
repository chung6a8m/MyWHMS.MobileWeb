# MW-01A — Hồ sơ kiểm chứng demo

Ngày **2026-12-12**, Windows, HTTP loopback. Phạm vi thực thi theo [roadmap](../roadmap/ROADMAP.md) và [ma trận nghiệm thu](ACCEPTANCE_MATRIX.md).

## Nguồn và bản build

| Thành phần | Định danh |
|---|---|
| Client runtime đã chạy | `7c795e2c7cff8a3b004d3dcd0c4084a18669ade2` |
| SHA-256 lockfile | `b0d96fdf3a8187359a064981ff7895403bd58599b0f3d4dfc49875eff68eac44` |
| Node / npm / Vite | `24.23.0` / `11.21.3` / `8.4.2` |
| Playwright / Chromium Headless Shell | `1.66.0` / `160.0.8195.19` |
| API contract và fixture | `mobile-v1`, fixture tổng hợp từ hợp đồng khảo sát tại `4609ccafcf424718c17a11169769c552f1392ed1`. Bản build ghi `verifiedBackendRevision: null`. |
| Demo | `dist-demo`, SHA-256 manifest `3a4c7e1a67cf055f1002e1e1479871224056cc00d301c7c0b9b8380766689965`, SHA-256 HTML `3ef0e804b2aaf9723ca49d41f4ed6fa2b8201ac148e0993b9ad8966f514bc785` |
| Live | `dist`, SHA-256 manifest `c4f7355249486c0a2c5c3d3f4395d76eec620d8435e84d2a2573fd074205168f`, SHA-256 HTML `6f4d1e6482d4d41d94a5496bced9ee722888843ee1804318a5414692bd7aa471` |

Manifest ghi `dirty: true` do phần tài liệu giao nhận đang được soạn. Source, cấu hình và test runtime tương ứng với SHA client nêu trên. Tài khoản tổng hợp `demo-a` (Minh Anh) đọc/tạo/sửa trong Kho Bình Tân; `demo-b` (Gia Hân) chỉ đọc trong Kho Thủ Đức. Mỗi trang có một gateway trong bộ nhớ, tải lại khởi tạo fixture gốc. [Nguồn fixture](../../src/mocks/fixtures.ts) · [Backend tham chiếu](https://github.com/chung6a8m/MyWHMS/tree/4609ccafcf424718c17a11169769c552f1392ed1).

## Kiểm tra thực tế

| Kiểm tra | Kết quả |
|---|---|
| `npm ci` | PASS với lockfile trên. npm cảnh báo peer của React Spring và staged-components. [Phụ thuộc](../engineering/DEPENDENCIES.md). |
| `npm run typecheck`, `npm run lint` | PASS. |
| `npm run test:unit` | 16 PASS trong 7 file. ID/decimal, flat payload, permission/generation, stale lookup, duplicate dispatch, offline/reconnect, revision conflict và ACK hỏng/mất. [Unit tests](../../tests/unit). |
| `npm run test:e2e -- --project=chromium` | 9 PASS ở 390×844, 360×800 và 1100×850. Chạy bằng `npm.cmd` trên PowerShell để chuyển cờ `--project` đến Playwright. [Draft](../../tests/browser/mobile-draft.spec.ts) · [Recovery](../../tests/browser/mobile-recovery.spec.ts). |
| `npm run build`, `npm run build:demo` | PASS. Vite báo chunk vào khoảng 513 kB minified (166 kB gzip) cho mỗi profile. |
| Smoke trên artifact qua Vite preview | PASS. `/m` trả 308, deep link trả shell, asset thiếu trả 404, URL dịch vụ ngoài base trả 404. Live hiển thị **Chưa kết nối MyWHMS**, không tải chunk gateway demo hoặc gửi request tới backend. Chromium không phát sinh lỗi/cảnh báo console trong smoke. |

Trong vòng đầu, ca tạo đơn phát hiện lựa chọn kho chưa được giữ trong form. Chọn kho chuyển sang popup và ca tạo/lưu/mở lại đã qua. Ca định tuyến phát hiện Vite mặc định trả shell cho asset thiếu. Cấu hình Vite dev/preview đã giới hạn HTML fallback dưới `/m/`. Rà soát độc lập phát hiện mất snapshot sau ACK thất lạc, form mở lại với cache trước Update và popup mắc kẹt sau Forward. Cả ba được tái hiện và kiểm tra lại trong suite Chromium. [Cấu hình Vite](../../vite.config.ts) · [Editor](../../src/features/sales/SalesDraftEditor.tsx).

## Gate theo phạm vi

| Gate | Bằng chứng MW-01A |
|---|---|
| MW-G01 | PASS ở phạm vi frontend demo. Overlay React 19 hoạt động trong các lượt mở/đóng dialog, popup và hiển thị toast. |
| MW-G02 | Kiểm chứng routing trên Vite dev và preview. Caddy, MVC assets, HTTPS và same-origin integration còn `NOT_VERIFIED`. |
| MW-G04 | PASS ở fixture cho MW-INPUT-01 và round-trip chính xác. Endpoint và wire format qua backend thật còn `NOT_VERIFIED`. |
| MW-G06 | PASS ở demo cho tạo ≥2 dòng, xóa và lưu/mở lại, revision, MW-NAV-01. SQL, reservation/ledger và stop/reopen môi trường thật còn `NOT_VERIFIED`. |
| MW-G07 | PASS ở demo cho lỗi phiên/quyền, account switch, unknown outcome, revision conflict, offline trước gửi và khóa sửa trong lúc lưu. |
| MW-G08 | PASS ở Chromium cho ba viewport đã thử, bàn phím desktop và focus popup. Android Chrome/iOS Safari trên thiết bị thật còn `NOT_VERIFIED`. |
| MW-G03, MW-G05, MW-G09, MW-G10 | Xác thực backend, authorization thật, release/rollback và nghiệm thu Owner còn `NOT_VERIFIED`. GitHub Actions công bố kết quả check `validate` theo SHA của PR. |

MW-BE-01 cung cấp bootstrap và qualification API trong repo MyWHMS. MW-01B kết nối profile đọc cùng origin sau khi có backend companion. [Roadmap](../roadmap/ROADMAP.md).


## Kiểm chứng sau review PR #2

Review ngày **2026-12-12** đánh giá HEAD `8210702515fd89ea3d3648d938253abdb42b738b`. Bằng chứng gốc ở các mục trên giữ SHA `7c795e2c7cff8a3b004d3dcd0c4084a18669ade2` và lần chạy CI gốc. [CI trước review](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48944580279).

| Finding | Thay đổi và kiểm chứng |
|---|---|
| F02-01, P1 | Khoá popup chỉnh sửa trong lúc chờ ACK và khi kết quả lưu chưa rõ. Callback cũ hết hiệu lực khi đóng popup hoặc bắt đầu lưu. ACK và bản giữ lại khi mất ACK dùng snapshot đã gửi. Playwright kiểm tra Forward với picker sản phẩm/khách hàng, xác nhận xoá đến trễ và mở lại đơn. Unit test đối chiếu payload đã gửi, dữ liệu lưu trong gateway và snapshot phục hồi. [Finding F02-01](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2#discussion_r4897479786). |
| F02-02, P2 | List và lookup ẩn kết quả cache khi refetch lỗi, hiển thị **Thử lại**. Chi tiết đơn giữ giá trị đang nhập, báo dữ liệu cũ và khoá sửa/lưu đến khi retry thành công. Kiểm tra refetch lỗi trên đúng query key rồi phục hồi. [Finding F02-02](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2#discussion_r4897479790). |

| Bằng chứng mới | Kết quả |
|---|---|
| Client runtime đã chạy | `30ad110ce7058c669c2a107ff103aa772db7129d`. Windows, Node `24.23.0`, npm `11.21.3`, Vite `8.4.2`, Playwright `1.66.0`, Chromium `160.0.8195.19`. SHA-256 lockfile `b0d96fdf3a8187359a064981ff7895403bd58599b0f3d4dfc49875eff68eac44`. |
| `npm run lint`, `npm run typecheck`, `npm run test:unit` | PASS. 19 unit test trong 7 file. |
| `npm.cmd run test:e2e -- --project=chromium` | PASS, 14 ca. Bốn ca mới tái hiện lỗi Forward và refetch trên bản trước sửa. Xác nhận xoá trễ cũng được kiểm chứng trên bản sửa. |
| `npm run build`, `npm run build:demo` | PASS. Hai manifest có `dirty: false`, `verifiedBackendRevision: null`. Vite vẫn cảnh báo chunk entry vượt 500 kB minified. |
| Live `dist` | SHA-256 manifest `ef2513e34e923c2eb9aa556c1af0fa01c269cc61e4db3446c6041d93a084ba5d`, SHA-256 HTML `b4e0e0afa98be553552811800edc56bb148a55a684ebdd30a9ff20ab0ca4a932`. |
| Demo `dist-demo` | SHA-256 manifest `7ec0897f316431d7b6c7c1ce6f1d1d62b45e1b3cd7ee3c3a048985559b6d4de0`, SHA-256 HTML `4bbf556f1f1bf37ade42432eed033a38b38c5b1534125e62a29e0626354a69a5`. |
| Smoke artifact qua Vite preview | PASS. HTTP loopback, redirect 308 từ `/m`, deep link 200, asset thiếu 404. Bản live hiển thị **Chưa kết nối MyWHMS**. Console Chromium không có lỗi hoặc cảnh báo trong lần smoke. |
| CI cho candidate | Check `validate` chạy với SHA của từng candidate trên [PR #2](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2/checks). |

Phạm vi kiểm chứng bổ sung là frontend mô phỏng. Backend HTTP, SQL, Caddy, thiết bị thật và Owner acceptance giữ trạng thái `NOT_VERIFIED`.

## Closeout — 2026-12-12

**MW-01A: OWNER_ACCEPTED / CLOSED**, giới hạn ở foundation và luồng UI với fixture trong bộ nhớ trang. Owner phê duyệt merge [PR #2](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2) tại HEAD chính xác `d7da81ab8a379d72181613b574afad29b0d8282f` và closeout trong phạm vi đã triển khai. [Owner acceptance](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2#issuecomment-7647587321) · [Review vòng 2](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2#pullrequestreview-6311752784). F02-01 và F02-02 VERIFIED FIXED; cả hai review threads đã resolved. Không còn finding chặn merge trong phạm vi review.

| Bằng chứng / mốc | SHA thực tế | Kết quả và nguồn |
|---|---|---|
| Local runtime ban đầu | `7c795e2c7cff8a3b004d3dcd0c4084a18669ade2` | 16 unit / 9 Chromium; giữ nguyên artifact hashes và giới hạn ở trên. |
| Local runtime sau fix | `30ad110ce7058c669c2a107ff103aa772db7129d` | 19 unit / 14 Chromium; hai build và smoke preview theo hồ sơ local ở trên. Delta tới final PR HEAD chỉ là receipt này. |
| Reviewed / Owner-approved PR HEAD | `d7da81ab8a379d72181613b574afad29b0d8282f` | Static review + CI logs; không phải lần chạy local mới của reviewer. |
| PR CI — synthetic merge | `fdad7badbe9d963f69db44bf4a81328c45b09b19` | [Run 48948004718](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48948004718), `validate` PASS; 19/19 unit, 14/14 Chromium. Base `a80d845f243322a022fbcfcb71e8306deb065de7`. |
| Merge commit / main CI | `2e2820ed73f0d7746d157dcb2ace0febe1e48c67` | [Run 48948925340](https://github.com/chung6a8m/MyWHMS.MobileWeb/actions/runs/48948925340), `validate` PASS; raw logs xác nhận checkout đúng SHA, 19/19 unit, 14/14 Chromium, npm ci/typecheck/lint/live build/demo build thành công. |

So sánh final PR HEAD với merge commit: không có file delta. Commit closeout kế tiếp chỉ đồng bộ tài liệu, không đổi runtime, toolchain, fixture hoặc tests; evidence runtime/CI trên giữ nguyên tested SHA, không gán sang commit tài liệu. Bằng chứng local được ghi theo hồ sơ triển khai; reviewer không chạy lại Windows/thiết bị thật.

**Phạm vi chấp nhận:** SPA độc lập dưới `/m/`, toolchain/lockfile, demo list/new/detail, lookup, editor Draft và hành vi recovery mô phỏng, tách build demo/live, smoke Vite và CI frontend. Các gate đã thử một phần ghi đúng profile ở trên; ma trận gate tích hợp đầy đủ không chuyển thành PASS. Backend thật, SQL, Caddy/cookie/CSRF/same-origin, Android/iOS thật, release/rollback và production readiness vẫn `NOT_VERIFIED`. Không phê duyệt triển khai production, thêm chức năng nghiệp vụ hay sửa repo backend.

**Tiếp theo:** MW-BE-01 (backend companion cần task/PR riêng trong MyWHMS), sau đó MW-01B (session/read integration). Xem [roadmap](../roadmap/ROADMAP.md).
