# MyWHMS.MobileWeb

Client mobile web độc lập của [MyWHMS](https://github.com/chung6a8m/MyWHMS), khởi đầu bằng màn mẫu nhập đơn cho nhân viên bán hàng.

## Quyết định đã chốt

Owner phê duyệt ngày **2026-12-12**:

- Repo riêng, build riêng và triển khai riêng; **Caddy cung cấp cùng origin** với backend MyWHMS.
- **React + TypeScript + Vite + Ant Design Mobile**, giữ **TanStack Router và TanStack Query** cho màn mẫu đầu tiên.

Định hướng kỹ thuật: `/m/` dành cho SPA, backend tiếp tục cung cấp MVC, đăng nhập và nghiệp vụ. Client gọi API qua URL cùng origin; dữ liệu và quyền được kiểm tra ở backend.

## Chạy demo

MW-01A đã được Owner chấp nhận và closeout trong phạm vi demo ngày 2026-12-12. [Hồ sơ closeout](docs/acceptance/MW-01A.md#closeout--2026-12-12).

Dùng Node **24.23.0** và npm **11.21.3**. Cài từ lockfile rồi mở bản demo.

```sh
npm ci
npm run dev:demo
```

Mở [http://127.0.0.1:5173/m/](http://127.0.0.1:5173/m/). Tài khoản Minh Anh tạo và sửa đơn ở Kho Bình Tân. Dùng **Tình huống mô phỏng** để đổi sang tài khoản Gia Hân chỉ đọc ở Kho Thủ Đức hoặc thử lỗi khi đang nhập. Các thay đổi demo tồn tại trong trang hiện tại và được tạo lại từ fixture khi tải lại.

```sh
npm run typecheck
npm run lint
npm run test:unit
npm exec -- playwright install --only-shell chromium
npm run test:e2e
npm run test:e2e:live
npm run build:demo
npm run build
```

`build:demo` sinh `dist-demo`. `build` sinh bản live trong `dist`. Mỗi bản build có manifest riêng.

## Chạy tích hợp đọc MW-01B

MW-01B đã **OWNER_ACCEPTED / CLOSED** ngày 2026-12-12 qua [PR #3](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/3), Main CI PASS, trong phạm vi đọc qua Caddy dev và dữ liệu tổng hợp. [Closeout](docs/acceptance/MW-01B.md#closeout--2026-12-12). Mốc tiếp theo là MW-01C; static artifact, thiết bị thật và production chưa được nghiệm thu.

Khởi động MyWHMS với hợp đồng `mobile-v1`, chạy `npm run dev` và mở `/m/` qua Caddy. Người dùng đăng nhập ở trang MyWHMS, xem đơn theo phạm vi kho và tra cứu khách hàng, sản phẩm khi xem trước đơn mới. Lưu Draft thật thuộc MW-01C. [Hướng dẫn Caddy dev](docs/engineering/DEPLOYMENT.md#4-hai-profile-dev-trên-laptop) · [Hồ sơ MW-01B](docs/acceptance/MW-01B.md).

## Đọc để triển khai

1. [Mục lục tài liệu](docs/INDEX.md).
2. [Owner decisions và mặc định kỹ thuật](docs/decisions/OWNER_DECISIONS.md).
3. [Kiến trúc](docs/architecture/ARCHITECTURE.md) và [màn mẫu bán hàng](docs/product/MOBILE_SALES_MVP.md).
4. [Hợp đồng API](docs/engineering/API_CONTRACT.md), [phiên và bảo toàn bản nháp](docs/engineering/SESSION_AND_DRAFTS.md).
5. [Dev trên laptop](docs/engineering/DEVELOPMENT_WORKFLOW.md), [triển khai Caddy](docs/engineering/DEPLOYMENT.md), [phụ thuộc](docs/engineering/DEPENDENCIES.md).
6. [Roadmap](docs/roadmap/ROADMAP.md), [acceptance](docs/acceptance/ACCEPTANCE_MATRIX.md), [kế hoạch MW-01A](docs/superpowers/plans/2026-12-12-mobile-foundation.md).
