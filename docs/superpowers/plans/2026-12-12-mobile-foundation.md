# MW-01A Mobile Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The active task's authorization and repository workflow control execution and approvals.

**Goal:** Tạo UI mẫu bán hàng có thể chạy độc lập trên laptop, với fixture rõ nhãn, routing mobile, editor Draft và hành vi lỗi có thể kiểm chứng.

**Architecture:** Static React SPA riêng dưới `/m/`, dùng Ant Design Mobile, TanStack Router/Query. Gateway có interface riêng cho fixture và live adapter tương lai; mock không được fallback cho live failure. Backend MyWHMS và Caddy integration thật thuộc các increment sau.

**Tech Stack:** React + TypeScript + Vite + Ant Design Mobile + TanStack Router/Query; React Hook Form + Zod; Vitest/RTL và Playwright theo [dependency policy](../../engineering/DEPENDENCIES.md).

**Spec:** [MOBILE_SALES_MVP](../../product/MOBILE_SALES_MVP.md), [API_CONTRACT](../../engineering/API_CONTRACT.md), [SESSION_AND_DRAFTS](../../engineering/SESSION_AND_DRAFTS.md), [acceptance](../../acceptance/ACCEPTANCE_MATRIX.md).

## Global Constraints

- Repo riêng + build riêng + triển khai riêng; Caddy cung cấp cùng origin.
- React + TypeScript + Vite + Ant Design Mobile cho màn mẫu đầu tiên; giữ TanStack Router/Query.
- Vite `base: '/m/'`; TanStack Router `basepath: '/m'`.
- Chỉ Draft; đơn mới dùng sản phẩm vật lý, đơn vị cơ sở, `TaxId: null`. Tổng chưa chốt hiện “Chưa chốt”. Không thêm `Notes` hoặc đổi `OrderDate`, `UnitMeasureId`, `LineId` của wire DTO.
- `Id`, `Revision`, `LineId`, `Quantity`, `UnitPrice` giữ dạng chuỗi; không `parseFloat`/`Number` cho các giá trị này.
- Mutation `retry: false`, `networkMode: 'always'`; chặn known-offline trước dispatch; không queue/persist/replay mutation.
- Nháp chưa lưu chỉ trong bộ nhớ tab; live mode không tự dùng fixture; không có service worker/PWA ở increment này.
- Đây là plan chưa thực thi. Chỉ mock được kiểm chứng tại MW-01A; session/API/SQL/Caddy thật và thiết bị chưa thử giữ `NOT_VERIFIED`.

## Review Focus

- Decimal/ID lớn và input đang gõ dở: Task 2/3 phải giữ nguyên precision, báo validation thay vì sửa số ngầm.
- Account đổi trong lúc response cũ về: Task 4 phải che dữ liệu cũ, bỏ response sai generation, không chuyển form sang người khác.
- Đơn có thuế/đơn vị khác hoặc đã Confirmed: Task 2/3 phải read-only và không xóa field để tạo payload hợp lệ giả.
- Mất ACK sau save và offline trước dispatch: Task 4 phải giữ `OutcomeUnknown` hoặc chặn gửi; reconnect không tạo request thứ hai.
- Back, panel và bàn phím: Task 3/5 phải giữ form/focus khi đóng panel; reload chỉ hứa mở lại bản đã lưu trong phạm vi gateway đang dùng.

---

## Task 1: Toolchain, app shell và route dưới `/m/`

**Files:** create `package.json`, `package-lock.json`, `.node-version`, `index.html`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `src/main.tsx`, `src/app/App.tsx`, `src/app/router.tsx`, `src/app/antd-render.ts`, `src/routes/root.tsx`, `src/routes/sales-orders.tsx`, `src/routes/sales-order-new.tsx`, `src/routes/sales-order-detail.tsx`, `src/shared/i18n/messages.ts`, `src/app/app.css`; test `tests/unit/app-shell.test.tsx`.

**Interfaces:** `createAppRouter(): AnyRouter` trả router với basepath `/m`; `configureMobileRendering(): void` đăng ký adapter render theo đúng versions đã pin. `App` nhận gateway qua provider ở Task 2; live mode chưa có transport phải hiện trạng thái chưa kết nối.

- [ ] Resolve một bộ stable có peer/engine tương thích theo DEPENDENCIES; kiểm tra registry/license, pin exact versions + lockfile và ghi versions đã chọn vào tài liệu. Ưu tiên Node/npm `24.23.0`/`11.21.3` nếu tương thích; không đổi backend.
- [ ] Tạo project và các npm script đã liệt kê trong DEVELOPMENT_WORKFLOW. Dùng TypeScript strict; `dev:demo`/`build:demo` đặt `VITE_API_MODE=mock` theo cách chạy được trên Windows, `dev`/`build` đặt live. Build demo vào `dist-demo`, live vào `dist`.
- [ ] Viết test `app-shell.test.tsx`: route `/m/sales/orders/new` resolve đúng; ID `'9007199254740993'` trong route không bị đổi; mock hiện nhãn “Dữ liệu mô phỏng”; live không hiện fixture; Dialog/Toast mở-đóng hai lần không lỗi render.
- [ ] Chạy `npm run test:unit -- tests/unit/app-shell.test.tsx`; xác nhận assertions thiếu hành vi fail có ý nghĩa, không chỉ fail do cài thiếu package.
- [ ] Tạo shell với NavBar, vùng nội dung và error boundary; route `/` chuyển tới danh sách trong basepath. Cấu hình `vi-VN`, message dictionary vi/en và render adapter. Chưa xây navigation đa tab không được MVP dùng.
- [ ] Chạy test trên, `npm run typecheck`, `npm run build` và `npm run build:demo`; expected exit 0, asset URL dưới `/m/`, demo/live phân biệt rõ. Ghi kết quả thực tế rồi commit foundation.

## Task 2: Hợp đồng client và mock gateway có provenance

**Files:** create `src/shared/api/contracts.ts`, `src/shared/api/decimal-input.ts`, `src/shared/api/errors.ts`, `src/shared/api/gateway.ts`, `src/mocks/fixtures.ts`, `src/mocks/gateway.ts`, `src/app/gateway-context.tsx`; test `tests/unit/contracts.test.ts`, `tests/unit/mock-gateway.test.ts`.

**Interfaces:** export `MobileBootstrapV1` đúng schema API_CONTRACT. Các model dưới đây là interface của client, không tuyên bố backend trả nguyên model này:

```ts
type DraftLineInput = {
  LineId: string; ProductId: number; UnitMeasureId: number;
  Quantity: string; UnitPrice: string;
};
type DraftSaveInput = {
  Id?: string; Revision?: string; WarehouseId: number; CustomerId: number;
  OrderDate: string; TaxId: null; Lines: DraftLineInput[];
};
type OrderSummary = {
  Id: string; Revision: string; Number: string; State: 1 | 2 | 3 | 4;
  WarehouseId: number; WarehouseName: string;
  CustomerId: number; CustomerName: string; OrderDate: string;
};
type OrderLineView = DraftLineInput & {
  ProductName: string; UnitName: string;
  productFacts: { Physical: boolean; BaseUnitMeasureId: number } | null;
};
type OrderDetails = {
  summary: OrderSummary; lines: OrderLineView[]; taxId: number | null;
  totals: { Subtotal: string | null; TaxAmount: string | null; Total: string | null };
  unsupported: ('tax' | 'unit' | 'state' | 'product' | 'metadata')[];
};
type Page<T> = { items: T[]; total: number; skip: number; take: number };
type CustomerOption = { Id: number; Name: string };
type ProductOption = {
  Id: number; Name: string; Physical: boolean;
  BaseUnitMeasureId: number; BaseUnitMeasureName: string; UnitPriceText: string;
};
type SaveAck = { Id: string; Revision: string; State: 1 };
type Search = { text: string; skip: number; take: number };
interface MobileGateway {
  bootstrap(signal?: AbortSignal): Promise<MobileBootstrapV1>;
  listOrders(query: Search & { warehouseId?: number }, signal?: AbortSignal): Promise<Page<OrderSummary>>;
  retrieveOrder(id: string, signal?: AbortSignal): Promise<OrderDetails>;
  searchCustomers(query: Search, signal?: AbortSignal): Promise<Page<CustomerOption>>;
  searchProducts(query: Search, signal?: AbortSignal): Promise<Page<ProductOption>>;
  saveDraft(input: DraftSaveInput): Promise<SaveAck>;
}
```

`normalizeDecimalInput(raw: string): string | null` chấp nhận dấu `.` hoặc một dấu `,` làm dấu thập phân, không chấp nhận hàng nghìn/mixed separators/exponent; kết quả canonical dấu `.` tối đa 13 chữ số nguyên/6 lẻ. Form giữ raw string đến validation/commit, không phá trạng thái đang gõ `'1,'`. `nextLineId(existing: readonly string[]): string` dùng số nguyên chính xác và giới hạn Int64 dương.

`OrderLineView` giữ ProductName/UnitName từ Retrieve, không phụ thuộc trang lookup hiện đang mở. `productFacts` là metadata client đã xác minh qua lookup/projection, không phải field backend Retrieve tự có. Thiếu facts thì gắn `metadata`, chỉ đọc và không tự thay UOM; save adapter chọn đúng field của DraftLineInput, không gửi labels/facts/unsupported.

- [ ] Viết `contracts.test.ts` với các case: `'9999999999999.999999'` giữ nguyên; `'1,25'` thành `'1.25'`; `'1.234,56'`, `'1e3'`, `'1.0000001'` bị từ chối; Quantity `'0'` invalid nhưng UnitPrice `'0'` valid; LineId `'9007199254740993'` giữ nguyên sau serialize/parse và next ID chính xác.
- [ ] Thêm assertions số chính xác: `expect(normalizeDecimalInput('9999999999999.999999')).toBe('9999999999999.999999')`, `expect(normalizeDecimalInput('1,25')).toBe('1.25')`, `expect(nextLineId(['9007199254740993'])).toBe('9007199254740994')`. Create phải thiếu cả Id/Revision; Update phải có cả hai là Int64 dương. ID > `'9223372036854775807'` và nextLineId khi đã hết miền giá trị phải fail rõ.
- [ ] Viết `mock-gateway.test.ts`: create rồi retrieve giữ chuỗi, update tăng revision; request revision cũ bị từ chối; draft có tax/non-base UOM/nonphysical hoặc metadata chưa xác minh trả unsupported và bị chặn save; API model không thêm Notes/DocumentDate.
- [ ] Chạy `npm run test:unit -- tests/unit/contracts.test.ts tests/unit/mock-gateway.test.ts`; expected FAIL ở các contract chưa hiện thực.
- [ ] Hiện thực parsers/model/gateway fixture, ít nhất hai account/kho, dữ liệu Việt có dấu và số dài. Fixture ghi baseline SHA khảo sát; fixture là dữ liệu tổng hợp, không copy khách hàng thật. Dùng `LineId` ổn định thay array index.
- [ ] Mock save chỉ vào bộ nhớ; copy đối tượng khi đọc/ghi để editor không sửa trực tiếp kho fixture. Thông báo mock là “Đã lưu dữ liệu mô phỏng”; reload không được hứa giữ fixture mới tạo. Chưa có live adapter thì fail closed với lỗi `BackendContractUnavailable`.
- [ ] Chạy lại hai file test và typecheck; expected PASS; commit contract/mock riêng với phạm vi evidence đã nêu.

## Task 3: Lookup và editor Draft bằng control mobile

**Files:** create `src/features/sales/SalesOrderList.tsx`, `SalesDraftEditor.tsx`, `SalesLineEditor.tsx`, `draft-form.ts`, `draft-state.ts` trong cùng thư mục; create `src/features/lookups/CustomerPicker.tsx`, `ProductPicker.tsx`, `src/shared/ui/DecimalInput.tsx`; modify route files; test `tests/unit/draft-editor.test.tsx`.

**Interfaces:** `SalesDraftEditor({ initial, gateway, onSaved })` dùng `initial: OrderDetails | null`, `gateway: MobileGateway`, `onSaved: (ack: SaveAck) => void`. Form của React Hook Form giữ header rỗng bằng nullable field riêng, chỉ tạo `DraftSaveInput` sau Zod validation. `DecimalInput` nhận `value: string`, `onChange: (raw: string) => void`; không chuyển number qua callback.

- [ ] Viết `draft-editor.test.tsx`: chọn kho/khách/sản phẩm, chỉnh qty/price, đóng/mở panel giữ raw values và LineId; xóa/sắp xếp không đổi ID; input chưa hợp lệ giữ được để sửa; view unsupported/state!=Draft chỉ đọc, không sinh save request. Mở lại đơn có sản phẩm ngoài trang lookup hiện tại vẫn hiện đúng ProductName/UnitName từ Retrieve.
- [ ] Thêm case lookup trả chậm cho từ khóa cũ: kết quả cũ không thay danh sách của từ khóa mới; trạng thái loading/empty/error riêng; nhấn chọn giữ form đang nhập.
- [ ] Chạy `npm run test:unit -- tests/unit/draft-editor.test.tsx`; expected FAIL ở hành vi chưa có.
- [ ] Hiện thực header, list dòng và Popup/DatePicker/Input/Stepper nếu wrapper được qualification. Ngày dùng chuỗi lịch, không convert UTC. Mẫu chưa có ghi chú/thuế/UOM chuyển đổi hoặc tổng preview; hiện “Chưa chốt”. Save bị chặn khi invalid/unsupported; quyền và save states ở Task 4.
- [ ] Khi panel mở, browser Back đóng panel trước khi rời editor; đóng panel phục hồi focus. Kiểm tra cả đóng bằng nút X rồi Back để không tạo vòng lặp history hoặc thoát sai. Rời route có dirty form hỏi trước; không mô tả `beforeunload` là bảo đảm chống OS thu hồi tab. Bố cục có safe area và thao tác chính tối thiểu 44×44 CSS px.
- [ ] Chạy lại tests/typecheck và mở dev demo để kiểm tra layout; ghi viewport/browser thực tế. Commit UI khi assertions đạt.

## Task 4: Session generation và save/recovery trong mock

**Files:** create `src/features/session/session-store.ts`, `SessionBoundary.tsx`, `src/features/sales/use-save-draft.ts`, `src/app/query-client.ts`; modify mock gateway; test `tests/unit/session.test.ts`, `tests/unit/save-outcome.test.tsx`.

**Interfaces:** `BlockedReason = 'NotLoggedIn' | 'AccountChanged' | 'AccountInactive' | 'AccessRevoked' | 'WarehouseScopeDenied' | 'ContractMismatch'`; `SessionSnapshot = { generation: number; context: MobileBootstrapV1 | null; status: 'checking' | 'ready' | 'unavailable' | 'reauthenticating' | 'blocked'; blockedReason: BlockedReason | null }`. `blockedReason` phải khác null khi blocked, bằng null ở ready. `isCurrentGeneration(sent: number): boolean` loại query và save ACK cũ. Save state: `idle | saving | saved | rejected | outcomeUnknown`. `useSaveDraft(gateway)` trả `save(input: DraftSaveInput): Promise<void>` và state; lý do khóa quyết định recovery theo SESSION_AND_DRAFTS.

- [ ] Viết `session.test.ts`: account A gửi query, context đổi B, response A về bị bỏ; form/cache A không hiện ở B; thiếu capability hoặc contract version khác chặn ghi; mock reauth cùng A giữ input, B không nhận input A. Hết phiên được reauth nhưng inactive/quyền chưa phục hồi vẫn khóa; không dùng login thành công để bỏ qua lý do khóa.
- [ ] Viết `save-outcome.test.tsx`: double-tap có một dispatch; mock ACK mất sau commit -> outcomeUnknown, không success hoặc lần gửi thứ hai; HTML/malformed ACK không success; revision conflict giữ input; offline trước bấm -> 0 dispatch cả sau reconnect. Trong saving, header/dòng bị khóa sửa và giá trị còn hiển thị. A gửi save rồi chuyển B/thu hồi quyền trước ACK: không success toast/route change/form reset/gán Id/Revision của A vào context mới và không replay.
- [ ] Chạy hai tests; expected FAIL có ý nghĩa rồi hiện thực state machine/query keys có account + warehouse + contract version. Query retry chỉ dành cho read; mutation đặt explicit `networkMode:'always'`, `retry:false`, không persistence/queue.
- [ ] Giữ editor snapshot riêng khi cần khóa/reauth; xóa display data và cache không còn được phép. Mock reauth là mô phỏng, không nhận/lưu password thật; UI recovery live sẽ được thực hiện ở MW-01B/C.
- [ ] Chạy tests/typecheck; expected PASS. Cập nhật fixture scenario selector chỉ trong demo/test. Commit recovery behavior và ghi rõ real cookies/account checks vẫn NOT_VERIFIED.

## Task 5: Browser proof, build separation và CI tối thiểu

**Files:** create `tests/browser/mobile-draft.spec.ts`, `tests/browser/mobile-recovery.spec.ts`, `.github/workflows/ci.yml`, `docs/acceptance/MW-01A.md`; modify README/DEPENDENCIES/ROADMAP với trạng thái thực tế. CI dùng phiên bản action được kiểm tra và pin theo policy repo tại thời điểm tạo.

**Interfaces:** Playwright Chromium project chạy demo server ở `/m/`; fixture có reset riêng cho mỗi test và không chạm database backend. Workflow có tên check ổn định `validate`, chạy typecheck/lint/unit/build và browser scope đã khai báo; cancellation/failed required work không thành PASS.

- [ ] Viết browser test luồng create/edit/save/reopen trong bộ nhớ mock, trực tiếp mở deep link fixture ID lớn, popup Back giữ input, dirty-route guard, forbidden/expired/unknown outcome không làm mất form hoặc gửi lặp.
- [ ] Chạy `npm run test:e2e -- --project=chromium`; expected failures giải thích được trước khi sửa. Test ở viewport 390×844 và 360×800, thêm keyboard/focus desktop; không gọi browser emulation là iPhone/Android thật.
- [ ] Hoàn thiện hành vi còn thiếu và build-mode separation. Live build không đưa người dùng vào demo; lỗi backend không sinh “đã lưu” từ fixture. Chạy `npm run build` và `npm run build:demo`; kiểm tra đúng base path và thư mục output.
- [ ] Chạy đúng các unit/browser checks bị ảnh hưởng; ghi failed attempt/fix nếu có. CI dùng `npm ci`, cache download hữu ích, không mang toàn bộ node_modules/dist vào evidence, không gọi toàn bộ SQL suite backend.
- [ ] Soạn MW-01A receipt: full client SHA, lock hash, versions, fixture baseline, command/result, screenshots/trace cần thiết, phạm vi mock và giới hạn thiết bị/live/Caddy. Chỉ cập nhật phần gate đã có bằng chứng.
- [ ] Mở PR độc lập và để review; không tự merge hoặc đổi MW-01B/C/D thành hoàn thành. Handoff rõ task tiếp theo MW-BE-01 và MW-01B.

## Self-review checklist cho người triển khai

- Spec coverage: từng yêu cầu màn mẫu thuộc Task 1–5 hoặc được gắn rõ cho increment tích hợp sau.
- Type consistency: `OrderDate`, `UnitMeasureId`, `LineId`, flat request, string values và bootstrap schema phải khớp API_CONTRACT.
- Review Focus: mỗi rủi ro ở đầu plan có test cụ thể, không chỉ một câu “handle edge cases”.
- Phạm vi: mock PASS không chứng minh backend/session/Caddy, và không mở chức năng Confirm/tax/UOM ngoài mẫu.
- Resource/evidence: một coordinator, ảnh hưởng được khoanh, mọi runtime claim gắn SHA đã thực thi.
