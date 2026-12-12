# Mục lục triển khai

Ngày lập: **2026-12-12**. Repo gồm hồ sơ **MW-00**, demo **MW-01A (OWNER_ACCEPTED / CLOSED)**, backend **MW-BE-01 (Main CI PASS)**, tích hợp đọc **MW-01B (OWNER_ACCEPTED / CLOSED; Main CI PASS)**, ghi Draft **MW-01C (OWNER_ACCEPTED / CLOSED; Main CI PASS)** trial tĩnh **MW-01D (OWNER_ACCEPTED / CLOSED; Main CI PASS trên phạm vi Windows loopback trial)** vòng đời đơn **MW-02 (OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED; dữ liệu tổng hợp Caddy dev/LocalDB)** và khôi phục bản nhập **MW-03 (OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED; IndexedDB opt-in, dữ liệu tổng hợp)**.

| Tài liệu | Nội dung cần dùng |
|---|---|
| [Owner decisions](decisions/OWNER_DECISIONS.md) | Quyết định đã chốt, mặc định kỹ thuật, phạm vi cần quyết định sau |
| [Architecture](architecture/ARCHITECTURE.md) | Ranh giới client/backend, cùng origin, cấu trúc dự kiến, hợp đồng giữa các lớp |
| [Mobile Sales MVP](product/MOBILE_SALES_MVP.md) | Luồng bán hàng mẫu, phạm vi hỗ trợ và hành vi UI |
| [API contract](engineering/API_CONTRACT.md) | Nguồn backend được đối chiếu, API hiện hữu, bootstrap v1 đã merge, precision và lỗi |
| [Session and drafts](engineering/SESSION_AND_DRAFTS.md) | Cookie/CSRF/account binding, hết phiên, mất phản hồi, giữ dữ liệu |
| [Development workflow](engineering/DEVELOPMENT_WORKFLOW.md) | Làm việc trên Windows laptop, mock/live/trial, kiểm chứng theo ảnh hưởng |
| [Deployment](engineering/DEPLOYMENT.md) | Caddy, đường dẫn, HTTPS, artifact, cache và rollback |
| [Dependencies](engineering/DEPENDENCIES.md) | Chính sách chọn/pin thư viện, form ownership, React compatibility |
| [Roadmap](roadmap/ROADMAP.md) | Increment, phụ thuộc backend và thứ tự hoàn thành |
| [Acceptance matrix](acceptance/ACCEPTANCE_MATRIX.md) | Các gate MW-G01..MW-G10, bằng chứng và trạng thái |
| [MW-01A implementation plan](superpowers/plans/2026-12-12-mobile-foundation.md) | Kế hoạch chi tiết cho foundation và màn mẫu có dữ liệu mô phỏng |
| [MW-01A receipt](acceptance/MW-01A.md) | Phạm vi mô phỏng, kết quả kiểm chứng, Owner acceptance và closeout |
| [MW-BE-01 receipt](acceptance/MW-BE-01.md) | Backend companion đã merge, provenance, quyền trial, Main CI và giới hạn |
| [MW-01B receipt và closeout](acceptance/MW-01B.md#closeout--2026-12-12) | Client live, Caddy dev, kiểm chứng đọc, session, kho, provenance và Owner acceptance |
| [MW-01C receipt và closeout](acceptance/MW-01C.md#closeout--2026-12-12) | Ghi Draft, precision, xung đột, khóa phiên/quyền, mất ACK và bằng chứng Caddy dev |
| [MW-01D receipt và closeout](acceptance/MW-01D.md#closeout--2026-12-12) | Artifact tĩnh, release/rollback, stop/reopen, F05-01/F05-02, Owner acceptance, Main CI và gate còn chờ |
| [MW-02 receipt và closeout](acceptance/MW-02.md#closeout--2026-12-13) | Confirm, Cancel, Close; reservation, F06-01/F06-02, Owner acceptance, Main CI và giới hạn |
| [MW-03 receipt và closeout](acceptance/MW-03.md#closeout--2026-12-13) | Khôi phục bản nhập, tài khoản/kho, revision, hết hạn, khóa sau mất ACK, F07-01–F07-04, Owner acceptance, Main CI và giới hạn |
| [Documentation baseline](acceptance/MW-00.md) | Phạm vi đối chiếu và kiểm tra cho commit tài liệu |

## Cách đọc trạng thái

`DOCUMENTED` xác nhận nội dung đã được ghi thành hợp đồng/kế hoạch. `PLANNED` là chưa triển khai. `NOT_VERIFIED` không được trình bày thành PASS. Bằng chứng thực thi phải nêu nguồn client, backend, artifact và môi trường thực tế. Việc chốt kiến trúc không tự phê duyệt mọi increment tương lai hoặc nghiệm thu production.

## Nguồn dự án liên quan

- [MyWHMS baseline](https://github.com/chung6a8m/MyWHMS/tree/4609ccafcf424718c17a11169769c552f1392ed1).
- [Backend Owner decisions](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/decisions/OWNER_DECISIONS.md).
- [Backend laptop workflow](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/engineering/LAPTOP_WORKFLOW.md).
- [Backend incremental requalification](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/engineering/INCREMENTAL_REQUALIFICATION.md).
