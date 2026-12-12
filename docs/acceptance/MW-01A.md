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
