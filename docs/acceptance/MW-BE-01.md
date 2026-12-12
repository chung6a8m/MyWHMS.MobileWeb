# MW-BE-01 — Backend companion acceptance

Ngày: **2026-12-12**. **LOCAL_VERIFIED / PR CI VERIFIED / OWNER_ACCEPTED / MERGED** trong phạm vi backend companion; Main CI còn đang kiểm tra, chưa đánh dấu CLOSED.

[MyWHMS PR #37](https://github.com/chung6a8m/MyWHMS/pull/37) · [Owner acceptance](https://github.com/chung6a8m/MyWHMS/pull/37#issuecomment-7648658988) · [Backend contract và local receipt](https://github.com/chung6a8m/MyWHMS/blob/a4e97dcfbf9cece6e669bac209683628fe7c45a2/docs/engineering/MW-BE-01-MOBILE-API.md).

## Provenance

| Identity | SHA / kết quả |
|---|---|
| Backend khảo sát | `4609ccafcf424718c17a11169769c552f1392ed1` |
| MobileWeb contract cung cấp cho backend (không chạy client) | `3b30b82aade43846b66d9e814c60adfd0cf2820b` |
| Backend runtime + fixture chạy laptop | `1940a1e12ce4689be72039897e8f76838dc3e082` |
| Backend final reviewed/approved PR HEAD | `cb902cd407144ff17666e4404b65ea8908c8bf04` |
| Backend merge commit | `a4e97dcfbf9cece6e669bac209683628fe7c45a2` |

Delta laptop tested SHA đến PR HEAD: chỉ `docs/architecture/APPLICATION_ARCHITECTURE.md`, `docs/engineering/MW-BE-01-MOBILE-API.md`, `docs/roadmap/ROADMAP.md`. Không đổi runtime, test harness, dependencies hoặc schema. Delta HEAD tới merge commit rỗng; source equivalence không phải một lần thực thi mới. Giữ đúng tested SHA của mọi receipt.

## Evidence đã review

- ZIP `MW-BE-01-1940a1e.zip`: SHA-256 `ea4aa4679f25b7515c5877e3d541612570ecbf4a297ac37c337208d6c429d132`; kiểm tra toàn vẹn và đối chiếu raw receipts thành công (E37-01 RESOLVED). ZIP gốc giữ tại hồ sơ Owner, không commit log/token/dữ liệu thô.
- Publish manifest `04cff45d6b8e5c347ea2d2cb29002174afd6c3980fea1d5a7e97026ebace9975` và Chrome receipt `d0a47f5095412d96414484e01e250d925f60bea5615b10bb2004e5d0f3d5f67b` khớp hash đã commit. DLL hash `417aa03de8b78b57343cdd03264a6c5c8001c860bae10de9b68a4200e77beebd` nhất quán giữa manifest và HTTP/Chrome receipts; binary không có trong ZIP, không tuyên bố rehash binary.
- Windows, SDK 10.0.405 / runtime 10.0.16, Node 24.23.0 / npm 11.21.3, LocalDB 15.0.4382.1, headless Chrome; HTTP loopback, synthetic database, cleanup PASS.
- Qualification build 13/13 phases, 0 warnings/errors; HTTP session PASS; Chrome 21 checks, 0 page errors; session-state unit tests 5/5. Reviewer đối chiếu hồ sơ, không chạy lại test trên laptop.
- PR CI tại `cb902cd407144ff17666e4404b65ea8908c8bf04`: [G-VENDOR](https://github.com/chung6a8m/MyWHMS/actions/runs/48951657989) PASS 2/2, [Foundation](https://github.com/chung6a8m/MyWHMS/actions/runs/48951658089) PASS 2/2.
- Main CI tại `a4e97dcfbf9cece6e669bac209683628fe7c45a2`: [G-VENDOR](https://github.com/chung6a8m/MyWHMS/actions/runs/48954532436) PASS; [Foundation](https://github.com/chung6a8m/MyWHMS/actions/runs/48954532473) IN_PROGRESS ở thời điểm ghi hồ sơ. Không gán PR CI thành Main CI.

## Phạm vi và gate

| Gate | Evidence MW-BE-01 | Gate tích hợp |
|---|---|---|
| MW-G03 | Bootstrap version, active/expired/inactive, expected-account, CSRF, ticket times và passive check, native session regression | NOT_VERIFIED |
| MW-G04 | Backend lookup field projection, paging/search, physical-product criteria, exact decimal string và wire types | NOT_VERIFIED |
| MW-G05 | Synthetic regular account, Warehouse scope, permission changes và server-side denial; shared rights ngoài mobile ghi rõ | NOT_VERIFIED |
| MW-G10 | Raw laptop evidence review, distinct SHA, PR CI và Owner acceptance | NOT_VERIFIED (Main CI và full client gates chưa hoàn tất) |

Trial account có MasterData:Read, Warehouse:View/Create/Update và grant kho rõ ràng. Quyền này không cô lập Sales; không suy ra Salesperson hay ownership policy. Chưa kiểm chứng Caddy/HTTPS, live MobileWeb account cache, round-trip Draft trên SPA, thiết bị thật, deployment hoặc quyền Sales thật. Không phê duyệt rollout.

**Tiếp theo:** xác nhận Main CI tại merge commit trước khi ghi CLOSED. MW-01B triển khai session/read integration trên cùng origin, giữ mutation thật khóa cho đến MW-01C. Không cần replay lịch sử backend nếu impact plan không yêu cầu.
