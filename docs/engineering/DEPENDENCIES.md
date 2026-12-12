# Thư viện và chính sách phiên bản

## Stack đã chốt

| Thành phần | Quyết định |
|---|---|
| React + TypeScript | Component/UI và type checking |
| Vite | Dev server/HMR và static build |
| Ant Design Mobile (`antd-mobile`) | Bộ UI mobile chính; không nhầm với package desktop `antd` |
| TanStack Router | Route, deep link, basepath `/m` |
| TanStack Query | Dữ liệu server, cache, điều phối request |

Owner đã chốt tên công nghệ, chưa chốt exact version set. **MW-00 không tạo package/lockfile và không tuyên bố install/build thành công.**

## Tập phụ thuộc đề xuất cho MW-01A

- React Hook Form và Zod: form state + validation; wrapper có kiểm soát cho control Ant Design Mobile. Không dùng đồng thời Ant Design Mobile `Form` để quản lý cùng giá trị.
- Vitest và React Testing Library: test hành vi, parser, session generation và form. Playwright: navigation/browser flow; mock test không thay bằng chứng API thật.
- CSS thông thường và CSS variables của Ant Design Mobile cho layout/theme. Chưa cần thêm Tailwind hoặc UI kit thứ hai; có thể bổ sung có lý do nếu phát sinh nhu cầu cụ thể.
- Mẫu đầu chưa tính tổng tiền ở client; hiện “Chưa chốt” cho giá trị backend chưa chốt. Chỉ thêm thư viện decimal khi mở chức năng preview/tính toán với rounding contract được kiểm chứng.
- Chưa cần Zustand, PWA plugin, Capacitor, native SDK hay một backend Node riêng. Chỉ thêm dependency khi có nhiệm vụ thực tế dùng nó.

## Cách chốt exact versions

Ở task đầu MW-01A, đọc registry/changelog và peer dependencies của một tập stable tương thích tại thời điểm thực hiện. Ưu tiên Node/npm `24.23.0`/`11.21.3` đang pin trong backend; xác minh engine của Vite/tooling trước khi chọn. Nếu không tương thích, ghi rõ nguyên nhân và dùng version frontend tương thích hoặc toolchain frontend riêng có kiểm soát; không tự thay pin backend.

Target kỹ thuật cho mẫu là React 19 với Ant Design Mobile v5 nếu bộ version stable vẫn phù hợp khi bắt đầu. Pin exact `react`/`react-dom` khớp nhau, TypeScript/Vite/TanStack/antd-mobile và các dependency trực tiếp vào `package.json`; commit lockfile, `.node-version`, `packageManager` và engines đã kiểm chứng. Record version, license và nguồn ở bảng dưới, không dùng `--force`/`--legacy-peer-deps` để che xung đột.

| Hồ sơ cần điền tại MW-01A | Trạng thái MW-00 |
|---|---|
| Resolved package versions + registry/source links | Chưa resolve; nhiệm vụ đầu của plan |
| Peer/engine compatibility và license inventory | Chưa kiểm chứng |
| `npm ci`, typecheck, tests, build trên Windows/CI | `NOT_VERIFIED` |
| Client bundle manifest và lock hash | Chưa tạo artifact |

Tài liệu Ant Design Mobile v5 cung cấp `unstableSetRender` để cấu hình render với React 19. Dùng đúng hướng dẫn của version đã pin, không fork thư viện vì chưa tích hợp adapter. Kiểm tra Toast/Dialog mở-đóng nhiều lần, cleanup, StrictMode, focus và form callbacks. [Hướng dẫn chính thức](https://mobile.ant.design/guide/v5-for-19/).

`Stepper.stringMode` hỗ trợ giá trị thập phân dạng chuỗi; không suy ra mọi parser/formatter khác cũng giữ precision. Wrapper đầu vào phải giữ được số đang gõ và chuẩn hóa theo contract khi validate. [Stepper source documentation](https://github.com/ant-design/ant-design-mobile/blob/master/src/components/stepper/index.en.md).

Locale `vi-VN` của thư viện cần được cấu hình cho cả component và các API imperative nếu dùng. Nhãn nghiệp vụ vi/en do app quản lý. [Internationalization](https://mobile.ant.design/guide/i18n/).

## Nâng cấp có kiểm soát

Nâng cấp theo PR có lý do, changelog/peer review và test theo ảnh hưởng. Đổi React/UI kit ưu tiên overlay/focus/form; đổi router ưu tiên basepath/Back/deep link; đổi Query ưu tiên account cache và mutation offline/retry; đổi Vite ưu tiên asset/HMR/proxy/build. Không tự cập nhật dependency trong lệnh dev hàng ngày.

Không copy vendor snapshots hoặc `node_modules` từ backend sang frontend. Repo riêng chia sẻ hợp đồng qua DTO/fixture/API version, không chia sẻ bí mật hoặc build side effects.
