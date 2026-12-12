# Kiến trúc mobile web

## 1. Ranh giới triển khai

MyWHMS.MobileWeb sở hữu source React, UI, navigation, form, API adapter và static artifact. MyWHMS sở hữu xác thực, quyền, warehouse scope, master data, document lifecycle và giao dịch SQL. Caddy ghép hai artifact dưới một origin công khai gồm cùng scheme, hostname và port.

```mermaid
flowchart TD
  B["Trình duyệt: /m/"] --> C["Caddy: cùng origin"]
  C -->|"/m/*"| S["Static artifact MobileWeb"]
  C -->|"API, đăng nhập, MVC"| A["MyWHMS ASP.NET Core"]
  A --> D["SQL Server"]
  S -.->|"JavaScript chạy trong trình duyệt"| B
```

Production chỉ cần phục vụ file build của client; Node là công cụ build/dev. Không nhúng React vào Razor để lấy biến toàn cục, không import source Serenity từ repo backend, không kết nối SQL từ browser. Tách triển khai cho phép phát hành UI độc lập **trong phạm vi API tương thích**; không có nghĩa mọi version client đều dùng được với mọi backend.

| Đường dẫn công khai | Thành phần xử lý | Yêu cầu |
|---|---|---|
| `/m` | Caddy | Redirect về `/m/` |
| `/m/assets/*` | Static artifact | File hash; thiếu file trả 404, không trả HTML |
| `/m/*` | Static SPA | Chỉ navigation của mobile có HTML fallback |
| `/Services/*` | MyWHMS | Giữ nguyên path; giữ mã lỗi và JSON |
| `/Account/*` | MyWHMS | Login/session; return URL nội bộ quay lại mobile |
| Các path MVC/assets khác | MyWHMS | Giữ giao diện/asset hiện hữu |

Chi tiết cache, proxy, HTTPS và rollback nằm trong [Deployment](../engineering/DEPLOYMENT.md).

## 2. Contract thay cho phụ thuộc source

Client lấy danh tính, capability và warehouse qua bootstrap versioned được nêu trong [API contract](../engineering/API_CONTRACT.md). Backend companion đã merge tại MyWHMS PR #37; xem [receipt MW-BE-01](../acceptance/MW-BE-01.md). Client live chưa được tích hợp. Không scrape HTML login, đọc biến Razor hoặc coi việc tải được `index.html` là đã đăng nhập.

Hợp đồng tách bốn lớp:

1. **Transport**: URL cùng origin, cookie, CSRF, expected account, HTTP/content type và lỗi mạng.
2. **Backend DTO**: tên trường, JSON shape, string ID/revision/decimal; gắn baseline và version.
3. **Application model**: mô hình dành cho màn Draft; adapter chuyển đổi tường minh, không che field không hỗ trợ.
4. **UI**: hiển thị capability, form và lỗi; backend vẫn quyết định mọi thao tác cuối cùng.

TanStack Query cache được phân vùng theo account, contract version và warehouse/filter thích hợp. Form đang sửa có state riêng; refetch không được ghi đè input. Session generation thay đổi khiến kết quả request cũ bị bỏ qua. Mutation không tự retry/queue/replay sau reconnect hoặc đăng nhập lại.

## 3. Cấu trúc source dự kiến

Các path dưới đây là kế hoạch cho MW-01A, chưa tồn tại ở MW-00.

| Path | Trách nhiệm |
|---|---|
| `src/app/` | Khởi tạo provider, router, query client, locale, Ant Design Mobile compatibility |
| `src/routes/` | Root, danh sách đơn, tạo đơn, chi tiết đơn và route error boundary |
| `src/features/session/` | Bootstrap, identity generation, trạng thái hết phiên/đổi tài khoản |
| `src/features/sales/` | Danh sách, editor Draft, line editor, logic UI và giữ input |
| `src/features/lookups/` | Chọn kho/khách hàng/sản phẩm; tìm kiếm có hủy response cũ |
| `src/shared/api/` | DTO, parse/validate response, HTTP adapter, error taxonomy |
| `src/shared/ui/` | Các wrapper mobile thực sự được dùng; không tạo design system riêng trước nhu cầu |
| `src/shared/i18n/` | vi/en message dictionaries và format hiển thị |
| `src/mocks/` | Fixture và adapter mô phỏng rõ nhãn; không fallback trong live mode |
| `tests/` | Contract, session, form và browser behavior theo gate |
| `deploy/`, `scripts/` | Cấu hình/launcher được tạo và kiểm chứng ở increment thích hợp |

Lookup mở bằng popup trong editor ở mẫu đầu, tránh chia một thao tác chọn hàng thành nhiều route. Deep link `/m/sales/orders/<id>` vẫn phải hoạt động khi tải lại. Dùng server `Id` để mở chứng từ đã lưu; `LineId` là chuỗi số nguyên dương do client cấp và giữ ổn định trong đơn, kể cả trước lần lưu đầu. Không lấy index mảng làm identity hoặc thay `LineId` khi sắp xếp.

## 4. UI và trạng thái

Ant Design Mobile là bộ UI chính. Router quản lý URL/navigation; Query quản lý server state; form quản lý input. Tránh hai bộ form state hoặc hai router cùng điều khiển một màn. Sticky footer có khoảng đệm safe area và không che input khi bàn phím mở. Locale của component và nhãn nghiệp vụ đều phải được cấu hình; ngày chứng từ và số gửi server không phụ thuộc format trình duyệt.

Không cần đưa desktop grid, docking, SSR, microfrontend runtime hoặc native wrapper vào mẫu. Có thể thêm một dependency cho decimal-safe preview nếu nghiệp vụ mẫu cần; preview phải ghi “Tạm tính”, không thay thế kết quả xác nhận ở backend. `null` của tổng tiền chưa chốt không được chuyển thành số không.

## 5. Tương thích và bằng chứng

Mỗi artifact ghi client SHA, dependency lock hash, API contract version và backend SHA/range đã kiểm chứng. Bootstrap không tương thích chặn ghi và hiển thị hướng xử lý. Thay đổi DTO dùng cơ chế mở rộng trước, giữ client đang sử dụng, rồi loại bỏ version cũ có kế hoạch. Rollback client chỉ được gọi là an toàn khi backend hiện tại vẫn phục vụ contract của artifact đó.

Đây là thiết kế, chưa chứng minh browser, laptop hay VPS chạy đúng. [Acceptance matrix](../acceptance/ACCEPTANCE_MATRIX.md) quy định các bằng chứng cần có.

## Nguồn

- [Backend architecture tại baseline](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/architecture/APPLICATION_ARCHITECTURE.md).
- [TanStack Router basepath](https://tanstack.com/router/latest/docs/api/router/RouterOptionsType#basepath-property).
- [TanStack Query mutation behavior](https://tanstack.com/query/latest/docs/framework/react/guides/mutations).
- [Ant Design Mobile React 19 compatibility](https://mobile.ant.design/guide/v5-for-19/).
