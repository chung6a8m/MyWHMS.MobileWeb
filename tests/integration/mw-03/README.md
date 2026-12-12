# Chạy kiểm chứng MW-03

Dùng checkout frontend đã commit, Node/npm theo pin của repo, Chromium Playwright và LocalDB `MyWhmsMobileB_Trial` hiện có. Chuẩn bị Caddy, `SessionHttp.dll` và publish MyWHMS theo [runner MW-02](../mw-02/README.md). Giữ dữ liệu thử và dùng thư mục Data Protection riêng cho lượt chạy.

1. Chạy Vite trên 5173 với `VITE_MW03_DRAFT_RECOVERY=true` và `npm run dev`.
2. Chạy Caddy dev với `MW_DEV_ORIGIN=https://127.0.0.1:8443` và `MW_DEV_BACKEND_PORT=5181` theo [profile Caddy](../../../docs/engineering/DEPLOYMENT.md#4-hai-profile-dev-trên-laptop).
3. Dùng các biến `MW01B_*` và lệnh `dotnet exec` của [MW-02](../mw-02/README.md), đổi `MW01B_BROWSER` sang `tests/integration/mw-03/browser.mjs` và `MW01B_RESULT` sang JSON trong thư mục scratch mới.

Runner xác minh SHA/hash publish và DLL, tạo dữ liệu tổng hợp mới, đọc Bootstrap với hai tài khoản thử và đổi grant kho. Ca mất ACK thực hiện Create trên backend rồi ngắt phản hồi ở trình duyệt. Ca cạnh tranh dùng một Update riêng thực sự qua backend. JSON báo số lệnh gửi từ trình duyệt và các revision đối chiếu. Chromium bỏ qua lỗi chứng chỉ loopback trong lượt chạy này.

Các ca F07 dùng ACK Update thật, chèn lỗi ghi IndexedDB ở trình duyệt và chèn HTTP 503 cho lượt Retrieve khi mở lại route. Lượt Retry sau khi bỏ 503 đi qua backend thật. F07-04 dùng hai tab để kiểm tra phần nhập RAM sau khi hoàn tất ACK của tab khác. Fixture kiểm tra cùng tình huống cho Create và Update, cũng như race khi bản nhập mới hơn đã thay bản cũ.

Để chạy fixture trình duyệt, đặt `VITE_MW03_DRAFT_RECOVERY=true` rồi chạy `npm run test:e2e:live -- --project=chromium`. Lượt này dùng Vite và response fixture để kiểm tra đầy đủ các ca cục bộ, offline và cạnh tranh giữa tab. Bỏ biến cho lượt regression live fixture mặc định. [Các ca và bằng chứng](../../../docs/acceptance/MW-03.md).
