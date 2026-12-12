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

## Chạy tích hợp với MyWHMS

MW-01B và MW-01C đã **OWNER_ACCEPTED / CLOSED**, với Main CI PASS trong phạm vi đọc và lưu Draft qua Caddy dev bằng dữ liệu tổng hợp. MW-01D đã **OWNER_ACCEPTED / CLOSED**, Main CI PASS, trong phạm vi bản build tĩnh, đổi release, rollback và mở lại Draft trên Windows loopback. Thiết bị thật, device CA trust, target host và production Sales authorization còn **NOT_VERIFIED**. [Closeout MW-01B](docs/acceptance/MW-01B.md#closeout--2026-12-12) · [Closeout MW-01C](docs/acceptance/MW-01C.md#closeout--2026-12-12) · [Closeout MW-01D](docs/acceptance/MW-01D.md#closeout--2026-12-12).

MW-02 đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** cho Confirm, Cancel, Close và reservation/recovery với dữ liệu tổng hợp qua Caddy dev/LocalDB. [Closeout MW-02](docs/acceptance/MW-02.md#closeout--2026-12-13). MW-03 đã **OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED** cho thử khôi phục bản nhập từ IndexedDB, opt-in với dữ liệu tổng hợp. [Closeout MW-03](docs/acceptance/MW-03.md#closeout--2026-12-13). Chưa phê duyệt PWA, đồng bộ offline hoặc rollout production.

Khởi động MyWHMS với hợp đồng `mobile-v1`, chạy `npm run dev` và mở `/m/` qua Caddy. Đăng nhập qua MyWHMS bằng tài khoản thử có quyền theo kho để xem đơn, tra cứu khách hàng và sản phẩm, tạo hoặc sửa Draft dùng đơn vị cơ sở. Mặc định phần đang nhập chỉ được giữ trong tab còn sống. Với profile thử nghiệm dữ liệu tổng hợp, `VITE_MW03_DRAFT_RECOVERY=true` bật khôi phục IndexedDB theo [hợp đồng phiên](docs/engineering/SESSION_AND_DRAFTS.md); không bật mặc định hoặc dùng như hàng đợi offline. [Hướng dẫn Caddy dev](docs/engineering/DEPLOYMENT.md#4-hai-profile-dev-trên-laptop) · [Chạy lại kiểm chứng ghi](tests/integration/mw-01c/README.md).

Để thử bản build, dùng `npm run trial -- activate` để chọn artifact đã đối chiếu provenance và `npm run trial -- serve` để chạy Caddy tĩnh. Dùng lại cùng workspace MyWHMS và thư mục trial khi dừng/mở lại. [Hướng dẫn Caddy trial và rollback](docs/engineering/DEPLOYMENT.md#2-chạy-caddy-trial-trên-laptop).

## Đọc để triển khai

1. [Mục lục tài liệu](docs/INDEX.md).
2. [Owner decisions và mặc định kỹ thuật](docs/decisions/OWNER_DECISIONS.md).
3. [Kiến trúc](docs/architecture/ARCHITECTURE.md) và [màn mẫu bán hàng](docs/product/MOBILE_SALES_MVP.md).
4. [Hợp đồng API](docs/engineering/API_CONTRACT.md), [phiên và bảo toàn bản nháp](docs/engineering/SESSION_AND_DRAFTS.md).
5. [Dev trên laptop](docs/engineering/DEVELOPMENT_WORKFLOW.md), [triển khai Caddy](docs/engineering/DEPLOYMENT.md), [phụ thuộc](docs/engineering/DEPENDENCIES.md).
6. [Roadmap](docs/roadmap/ROADMAP.md), [acceptance](docs/acceptance/ACCEPTANCE_MATRIX.md), [kế hoạch MW-01A](docs/superpowers/plans/2026-12-12-mobile-foundation.md).
