# MyWHMS.MobileWeb

Client mobile web độc lập của [MyWHMS](https://github.com/chung6a8m/MyWHMS), khởi đầu bằng màn mẫu nhập đơn cho nhân viên bán hàng.

## Quyết định đã chốt

Owner phê duyệt ngày **2026-12-12**:

- Repo riêng, build riêng và triển khai riêng; **Caddy cung cấp cùng origin** với backend MyWHMS.
- **React + TypeScript + Vite + Ant Design Mobile**, giữ **TanStack Router và TanStack Query** cho màn mẫu đầu tiên.

Định hướng kỹ thuật: `/m/` dành cho SPA, backend tiếp tục cung cấp MVC, đăng nhập và nghiệp vụ. Client gọi API qua URL cùng origin; dữ liệu và quyền được kiểm tra ở backend.

## Chạy MW-01A

MW-01A đã được Owner chấp nhận và closeout trong phạm vi demo ngày 2026-12-12 ([PR #2](https://github.com/chung6a8m/MyWHMS.MobileWeb/pull/2)). Live integration, Caddy và thiết bị thật chưa được kiểm chứng; xem [hồ sơ closeout](docs/acceptance/MW-01A.md#closeout--2026-12-12).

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
npm run build:demo
npm run build
```

`build:demo` sinh `dist-demo`. `dev` và `build` bật live; `build` sinh `dist`, hiện **Chưa kết nối MyWHMS** cho đến khi có adapter tích hợp. Mỗi bản build có manifest riêng. Xem [hồ sơ kiểm chứng MW-01A](docs/acceptance/MW-01A.md).

Backend tham chiếu tại SHA `4609ccafcf424718c17a11169769c552f1392ed1`. Hợp đồng bootstrap cần MW-BE-01 trước khi tích hợp. [MyWHMS baseline](https://github.com/chung6a8m/MyWHMS/tree/4609ccafcf424718c17a11169769c552f1392ed1).

## Đọc để triển khai

1. [Mục lục tài liệu](docs/INDEX.md).
2. [Owner decisions và mặc định kỹ thuật](docs/decisions/OWNER_DECISIONS.md).
3. [Kiến trúc](docs/architecture/ARCHITECTURE.md) và [màn mẫu bán hàng](docs/product/MOBILE_SALES_MVP.md).
4. [Hợp đồng API](docs/engineering/API_CONTRACT.md), [phiên và bảo toàn bản nháp](docs/engineering/SESSION_AND_DRAFTS.md).
5. [Dev trên laptop](docs/engineering/DEVELOPMENT_WORKFLOW.md), [triển khai Caddy](docs/engineering/DEPLOYMENT.md), [phụ thuộc](docs/engineering/DEPENDENCIES.md).
6. [Roadmap](docs/roadmap/ROADMAP.md), [acceptance](docs/acceptance/ACCEPTANCE_MATRIX.md), [kế hoạch MW-01A](docs/superpowers/plans/2026-12-12-mobile-foundation.md).

Mốc tiếp theo là MW-BE-01 cho hợp đồng backend và MW-01B cho tích hợp đọc cùng origin.
