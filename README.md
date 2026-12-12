# MyWHMS.MobileWeb

Client mobile web độc lập của [MyWHMS](https://github.com/chung6a8m/MyWHMS), khởi đầu bằng màn mẫu nhập đơn cho nhân viên bán hàng.

## Quyết định đã chốt

Owner phê duyệt ngày **2026-12-12**:

- Repo riêng, build riêng và triển khai riêng; **Caddy cung cấp cùng origin** với backend MyWHMS.
- **React + TypeScript + Vite + Ant Design Mobile**, giữ **TanStack Router và TanStack Query** cho màn mẫu đầu tiên.

Định hướng kỹ thuật: `/m/` dành cho SPA, backend tiếp tục cung cấp MVC, đăng nhập và nghiệp vụ. Client gọi API qua URL cùng origin; dữ liệu và quyền được kiểm tra ở backend.

## Trạng thái

**MW-00 — DOCUMENTED.** Repo hiện chứa hồ sơ triển khai và quy ước Git. Chưa có ứng dụng, package lock, pipeline CI, launcher hay cấu hình Caddy đã chạy kiểm chứng. Mọi gate runtime bắt đầu ở `NOT_VERIFIED`; quyết định kiến trúc không phải nghiệm thu phần mềm.

Backend được đối chiếu tại [`4609ccafcf424718c17a11169769c552f1392ed1`](https://github.com/chung6a8m/MyWHMS/commit/4609ccafcf424718c17a11169769c552f1392ed1). Backend vẫn cần PR bổ sung hợp đồng SPA trước khi tích hợp thật; chưa có thay đổi backend trong repo này.

## Đọc để triển khai

1. [Mục lục tài liệu](docs/INDEX.md).
2. [Owner decisions và mặc định kỹ thuật](docs/decisions/OWNER_DECISIONS.md).
3. [Kiến trúc](docs/architecture/ARCHITECTURE.md) và [màn mẫu bán hàng](docs/product/MOBILE_SALES_MVP.md).
4. [Hợp đồng API](docs/engineering/API_CONTRACT.md), [phiên và bảo toàn bản nháp](docs/engineering/SESSION_AND_DRAFTS.md).
5. [Dev trên laptop](docs/engineering/DEVELOPMENT_WORKFLOW.md), [triển khai Caddy](docs/engineering/DEPLOYMENT.md), [phụ thuộc](docs/engineering/DEPENDENCIES.md).
6. [Roadmap](docs/roadmap/ROADMAP.md), [acceptance](docs/acceptance/ACCEPTANCE_MATRIX.md), [kế hoạch MW-01A](docs/superpowers/plans/2026-12-12-mobile-foundation.md).

Mốc đầu tiên là **MW-01A: UI mẫu chạy độc lập với dữ liệu mô phỏng được ghi nhãn rõ**. Mốc dùng API thật cần hoàn thành hợp đồng backend, rồi kiểm chứng lưu/mở lại bản nháp và cấu hình cùng origin. Thực hiện từng increment qua PR độc lập; không tự triển khai production hoặc tự merge khi chưa có chỉ thị tương ứng.
