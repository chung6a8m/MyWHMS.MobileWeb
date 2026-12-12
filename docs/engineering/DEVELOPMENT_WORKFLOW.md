# Quy trình phát triển trên laptop

## 1. Nguyên tắc

Laptop Windows tiếp tục dùng được với kiến trúc đã chọn. UI có repo và build riêng; không cần dựng lại toàn bộ backend mỗi lần sửa React. Chưa có số đo tài nguyên cho MobileWeb, vì vậy tài liệu không cam kết RAM/thời gian build cụ thể.

Giữ một checkout frontend và một checkout backend đang dùng. Một coordinator điều phối build/publish/SQL/browser nặng; agent khác có thể đọc, sửa file riêng và review. Không tự tạo nhiều `node_modules`, bản publish hoặc LocalDB cho từng agent.

## 2. Ba mức làm việc

| Mức | Tiến trình cần chạy | Khi dùng | Bằng chứng cung cấp |
|---|---|---|---|
| **UI mô phỏng** | Vite + browser | MW-01A; sửa layout, popup, bàn phím, navigation | Chỉ chứng minh UI với fixture; không chứng minh auth/API/SQL |
| **Tích hợp hàng ngày** | MyWHMS + LocalDB hiện có + Vite + Caddy native | MW-01B/C; API thật, session, lưu Draft | Cùng origin, đúng backend SHA/profile; HTTP và HTTPS ghi riêng |
| **Thử bản build** | MyWHMS + LocalDB + Caddy + static artifact | MW-01D; deep link, cache, phát hành/rollback | Hành vi artifact đã build; Vite có thể dừng |

Profile live chuẩn dùng `/m/` nhất quán qua Caddy. Vite-only proxy là tùy chọn sau khi chứng minh đủ login assets, cookie, API và return URL; không coi việc một API trả được JSON là đã kiểm chứng toàn bộ profile. Xem [Deployment](DEPLOYMENT.md).

## 3. Tái sử dụng backend hiện có

Backend baseline được đọc tại `4609ccafcf424718c17a11169769c552f1392ed1`, có pin .NET SDK `10.0.405`, Node `24.23.0`, npm `11.21.3`. Đây là thông tin từ repo, không phải kết quả kiểm tra máy của Owner trong lần làm việc này. Frontend ưu tiên dùng cùng Node/npm nếu dependency set được qualification tương thích; không đổi toolchain backend để tiện cài UI.

Backend hiện có `scripts/dev/Start-Dev.ps1 -Workspace <existing-workspace> -NoBrowser`. Lệnh chạy published release đã chọn, không build source vừa sửa. Muốn thử C# mới phải chạy source host theo cấu hình backend hoặc chọn lại release đã publish theo quy trình của backend. Không bịa tham số `-Mobile`/`-Frontend` cho launcher hiện tại.

Giữ workspace và dữ liệu trial qua stop/reopen; không reseed/reset để giả lập việc lưu thành công. LocalDB hiện hữu đủ cho mẫu; container/WSL không phải điều kiện bắt buộc. Nếu chưa có workspace, thực hiện hướng dẫn trial của backend một lần, không lặp lại cho mỗi phiên dev UI.

HTTPS qua Caddy cần cấu hình forwarded headers ở host. Trial manager hiện có lọc biến môi trường; không sửa trực tiếp release hoặc giả định env var sẽ vượt qua cơ chế này. Mẫu HTTP loopback được ghi đúng phạm vi, không được gọi là kiểm chứng secure cookie hoặc điện thoại thật.

## 4. Giao diện lệnh cần tạo theo increment

Các lệnh npm dưới đây phục vụ demo, tích hợp và thử bản build.

| Lệnh | Đầu ra / điều kiện |
|---|---|
| `npm ci` | Cài đúng lockfile; chỉ khi đổi dependency hoặc chưa có install phù hợp |
| `npm run dev:demo` | UI fixture với nhãn “Dữ liệu mô phỏng”; Vite tại base `/m/` |
| `npm run dev` | Live mode; thiếu backend/contract thì báo chưa kết nối, không dùng dữ liệu giả |
| `npm run typecheck` | Kiểm tra TypeScript strict |
| `npm run lint` | Quy ước code, import và lỗi có ý nghĩa |
| `npm run test:unit` | Vitest cho contract/session/form logic cần kiểm chứng |
| `npm run test:e2e` | Browser suite Chromium ở 360, 390 và desktop; cài browser Playwright trước |
| `npm run test:e2e:live` | Chromium chạy live bundle qua Vite với response fixture để thử account switch và phản hồi đến muộn |
| `npm run build:demo` | Artifact demo riêng `dist-demo`, có nhãn; không dùng làm release live |
| `npm run build` | Artifact live trong `dist`; ghi version manifest, không chứa secret |
| `npm run trial -- activate` và `npm run trial -- serve` | Kiểm tra artifact, chuyển release và chạy Caddy 2.11.2 foreground trên loopback |

Chạy hai suite Chromium tuần tự để Vite dùng chung checkout. Xem [Caddy dev MW-01B](DEPLOYMENT.md#4-hai-profile-dev-trên-laptop) để ghép Vite với cổng backend thực tế. Khởi động và dừng [Caddy trial](DEPLOYMENT.md#2-chạy-caddy-trial-trên-laptop) ở terminal riêng, giữ workspace MyWHMS khi mở lại.

VS Code phù hợp để sửa frontend; Visual Studio hoặc CLI hiện có vẫn dùng cho backend. Đổi UI sử dụng HMR; chỉ build static khi kiểm chứng artifact. Browser mô phỏng viewport giúp vòng lặp nhanh; bàn phím, safe area và hành vi Back cần thêm thiết bị thật.

## 5. PR, CI và kiểm chứng theo ảnh hưởng

Trước khi chạy kiểm chứng, ghi increment, client candidate SHA, backend SHA/artifact, gate áp dụng và delta từ từng bằng chứng tái sử dụng. Chạy phần bị ảnh hưởng; giữ SHA và giới hạn của bằng chứng cũ. Nếu ảnh hưởng không khoanh được thì mở rộng kiểm chứng.

| Loại thay đổi | Kiểm chứng thông thường |
|---|---|
| Tài liệu | Liên kết nội bộ, quyết định, source trace, tính nhất quán; ví dụ executable chưa chạy ghi rõ giới hạn |
| Layout/component | Typecheck/lint, hành vi UI bị đổi, browser/mobile tương ứng |
| Session/transport/query cache | Contract + account switch + hết phiên + concurrency/response cũ + API thật |
| DTO/decimal/save | Round-trip, precision, lỗi validation/revision, lost ACK; backend companion gate nếu cần |
| Base path/Caddy/build/dependency | Build artifact, deep link, login/API/assets/HMR, compatibility và regression liên quan |

MW-01A cung cấp CI frontend tối thiểu; chưa chạy suite SQL toàn backend từ repo UI. Chỉ gọi backend qualification khi có ảnh hưởng nghiệp vụ/security/schema cần kiểm chứng. Required checks thực tế và branch rules không bị bỏ qua bởi phân loại “frontend”. PR CI, main CI, laptop, browser emulation, thiết bị thật và target host là các mức bằng chứng riêng.

Mỗi receipt cần: full client SHA, backend SHA/build ID, lock hash, command/selection, environment/browser/profile, fixture, expected/actual, failures và giới hạn. Không ghi “final HEAD PASS” khi runtime thực tế chạy một SHA khác; nêu delta và lý do reuse. Không ghi lại cookie, antiforgery token hay dữ liệu khách hàng thật trong log/evidence.

## 6. Dung lượng và dữ liệu

Giữ dependency cache hữu ích, một output hiện hành và release rollback cần thiết. Raw evidence tách khỏi `node_modules`/`dist`; ZIP bằng chứng không chứa cả cây dependency hoặc SQL data. Thu dọn chỉ artifact của task được xác định rõ, giữ manifest và lỗi cần điều tra. Không tự xóa LocalDB, backup, thư mục trial hoặc bằng chứng đã nghiệm thu.

## Nguồn

- [Backend laptop workflow](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/engineering/LAPTOP_WORKFLOW.md).
- [Start-Dev](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/scripts/dev/Start-Dev.ps1), [DevRuntime](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/scripts/dev/DevRuntime.ps1).
- [Backend global.json](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/global.json), [package.json](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/src/MyWHMS.Web/package.json).
- [Impact-based requalification](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/engineering/INCREMENTAL_REQUALIFICATION.md).
