# Quyết định và phạm vi MyWHMS.MobileWeb

Ngày ghi nhận: **2026-12-12**. Owner: Phạm Chung. Nguồn phê duyệt là chỉ thị trong phiên làm việc yêu cầu commit tài liệu vào `chung6a8m/MyWHMS.MobileWeb`.

## Quyết định Owner đã phê duyệt

| ID | Quyết định | Hệ quả |
|---|---|---|
| OWN-MW-01 | Repo riêng + build riêng + triển khai riêng; Caddy cung cấp cùng origin | Client có vòng đời source/artifact riêng. Caddy ghép URL công khai; backend MyWHMS tiếp tục thực thi nghiệp vụ. |
| OWN-MW-02 | React + TypeScript + Vite + Ant Design Mobile cho màn mẫu đầu tiên; giữ TanStack Router/Query | Không thay sang Ionic/Framework7 hoặc framework SPA khác khi triển khai mẫu. Đánh giá bằng luồng bán hàng cụ thể. |
| OWN-MW-03 | Soạn và commit hồ sơ phục vụ triển khai vào repo MobileWeb | Phê duyệt công việc tài liệu và commit hiện tại; chưa phải nghiệm thu runtime hoặc lệnh triển khai production. |
| OWN-MW-04 | MW-02 gồm Confirm, Cancel và Close theo API hiện có, nghiệm thu bằng dữ liệu tổng hợp | Dùng quyền và quy tắc kho hiện hành của MyWHMS. Owner đã chấp nhận phạm vi triển khai ngày 2026-12-13 tại HEAD `18c5b7fd43fb9528a023d6b11ea498ea95bdbb88`; [closeout MW-02](../acceptance/MW-02.md#closeout--2026-12-13). Không phê duyệt rollout production. |
| OWN-MW-05 | MW-03 thử khôi phục bản nhập bằng IndexedDB sau khi tải lại hoặc đóng tab, dùng dữ liệu tổng hợp | Owner duyệt phạm vi và tiêu chí trong phiên giao việc ngày 2026-12-13. Xác minh lại tài khoản, quyền và kho. Nội dung hết hạn sau 24 giờ, có thể xóa, đối chiếu revision và giữ khóa khi chưa rõ kết quả ghi. Owner chấp nhận phạm vi triển khai ngày 2026-12-13 tại HEAD `5a0b73234549e30a34633d306b4eba42766487ea`; [closeout MW-03](../acceptance/MW-03.md#closeout--2026-12-13). Chỉ opt-in với dữ liệu tổng hợp, không phê duyệt rollout production. |

## Mặc định kỹ thuật được chọn để triển khai kế hoạch

Đây là đề xuất cụ thể của hồ sơ, không phải các lựa chọn Owner đã được hỏi và trả lời riêng. Có thể điều chỉnh trong PR khi vẫn giữ phạm vi được phê duyệt và ghi lý do/ảnh hưởng.

- URL gốc mobile `/m/`; SPA route base `/m`; API và đăng nhập giữ đường dẫn gốc của backend.
- Static SPA, không SSR và không yêu cầu Node server ở production. Caddy phục vụ artifact; backend giữ MVC hiện hữu.
- Tái sử dụng cookie/session của backend qua cùng origin. Không thêm JWT, BFF, máy chủ xác thực hoặc domain riêng cho mẫu.
- Mẫu đầu: tra cứu khách hàng/sản phẩm, tạo/sửa/lưu/mở lại đơn Draft; chưa xác nhận, giữ chỗ, xuất kho hoặc giao hàng.
- React Hook Form + Zod là lựa chọn tích hợp form đề xuất; một form có một chủ sở hữu state. Ant Design Mobile cung cấp control; TanStack Query quản lý dữ liệu server, không giữ bản form đang sửa.
- Mặc định bản nháp đã lưu mở lại từ backend và phần đang nhập giữ trong trang còn sống. MW-03 đã nghiệm thu thử IndexedDB opt-in với dữ liệu tổng hợp theo OWN-MW-05; không hỗ trợ ghi offline, không tự replay.
- Bắt đầu bằng UI mô phỏng rõ nhãn, sau đó cùng origin với backend thật. Bootstrap JSON có version là hạng mục backend bổ sung, không phải API hiện đang có.
- Dùng khả năng/quyền hiệu lực từ backend để cho phép thao tác. Tài khoản mẫu có dữ liệu thử; không tự định nghĩa chính sách “chỉ thấy khách hàng/đơn do mình phụ trách”.
- Chốt exact dependency set và lockfile ở MW-01A sau kiểm chứng tương thích. Không cài `latest` lại ở mỗi lần build.

## Phạm vi chưa phê duyệt thành chức năng sản phẩm

| Vấn đề | Cách xử lý hiện tại |
|---|---|
| Vai trò Sales riêng và phạm vi khách hàng/đơn theo nhân viên | Backend baseline chưa cung cấp hợp đồng này. Không suy ra từ warehouse scope. Thiết kế và duyệt chính sách trước rollout cho người dùng thật. |
| Giao hàng, xuất kho, thu tiền | Ngoài phạm vi MW-02. Confirm giữ hàng theo nghiệp vụ hiện hành của backend. |
| PWA, đồng bộ offline, thử OS thu hồi tab trên thiết bị thật | MW-03 giới hạn ở khôi phục trên trình duyệt thử theo OWN-MW-05. Cần phạm vi riêng cho PWA và đồng bộ, cùng bằng chứng thiết bị trước khi tuyên bố hành vi thu hồi tab trên điện thoại. |
| Đóng gói native, push, GPS, camera/barcode | Không kéo SDK/toolchain native vào mẫu hiện tại. |
| Domain riêng, CORS, JWT/SSO, nhiều backend host | Chỉ đánh giá khi có yêu cầu mới. |
| DNS thật, VPS, go-live và ngân sách thiết bị | Không thuộc commit này. Kiểm chứng đích triển khai và lệnh phát hành là bước riêng. |

## Quan hệ với quyết định backend

Backend giữ chính sách single-company/multi-warehouse, Serenity permissions, dữ liệu số chính xác, document lifecycle và các kiểm soát nghiệp vụ đã chốt. Mobile không được tạo cách tính tồn kho hoặc transaction khác.

[Architecture hiện tại của backend](https://github.com/chung6a8m/MyWHMS/blob/4609ccafcf424718c17a11169769c552f1392ed1/docs/architecture/APPLICATION_ARCHITECTURE.md) còn ghi “No separate SPA”. Quyết định OWN-MW-01/02 là phạm vi mở rộng đã được Owner cho phép đối với **client mobile riêng**, không thay UI MVC mặc định. PR backend MW-BE-01 phải đồng bộ đoạn tài liệu đó và hợp đồng API liên quan; commit hiện tại không sửa repo backend.

Một thay đổi kiến trúc lớn cần ghi ADR/decision mới. Điều chỉnh thông thường về bố cục, tên component hoặc chia file không cần thêm vòng phê duyệt.
