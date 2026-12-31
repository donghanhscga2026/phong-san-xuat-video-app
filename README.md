# Quản lý Phòng sản xuất video — v1

Ứng dụng quản lý vận hành Phòng sản xuất video theo đặc tả
`docs/mo-hinh-phong-san-xuat-video-v1.md` và demo HTML đã duyệt trong `demo/index.html`.

## Cơ cấu và bàn giao

- Ní Cương: chủ sở hữu, ra yêu cầu, duyệt kết quả, quyết việc lớn.
- Leo: giám đốc, quản lý thông tin, phân công, kiểm chứng, báo cáo ní.
- Trợ lý 10: Trưởng phòng video, điều hành phòng và vận hành ứng dụng khi bàn giao.
- Video 13/14/15: nhân sự sản xuất.
- CCode1 / phòng phần mềm: tạo ứng dụng, hỗ trợ kỹ thuật và nâng cấp qua Leo điều phối.

## Kiến trúc v1

- Đích bàn giao: ứng dụng Vercel mở được bên ngoài Muse. Bản Muse Space chỉ là
  bản đối chiếu/tạm, không phải đích bàn giao.
- Dữ liệu vận hành thật lưu một nơi duy nhất trong Vercel Blob private của dự án Vercel (một tài liệu trạng thái JSON; schema Postgres trong `db/schema.sql` để nâng cấp Neon khi cần)
  (Staff, Job, QuotaLog, Standard, JobHistory). Không nhập song song trong repo/Space.
- Repo này: mã nguồn ứng dụng Vercel (`public/`, `api/app.js`), mô hình dữ liệu,
  đặc tả, demo đã duyệt và cổng kiểm tra CI.
- Vercel: chỉ kết nối/deploy đúng tài khoản/team/project được gọi tên
  (“Vercel 11”) và kiểm chứng trước khi deploy, không kết nối dàn trải.

## Biến môi trường Vercel

Cấu hình trong Vercel Project Settings, không ghi giá trị thật vào repo/chat:

- `BLOB_READ_WRITE_TOKEN`: tự cấp khi gắn Vercel Blob private store vào dự án.
- `AUTH_SECRET`: khóa ký phiên đăng nhập vai trò.
- `ROLE_PINS_JSON`: JSON mã PIN theo vai trò, ví dụ
  `{"cuong":"...","leo":"...","troly10":"...","video13":"...","video14":"...","video15":"...","ccode1":"..."}`.

## Quy trình tự động và gói nhất quán

Ní bảo Leo → Leo chuyển Trưởng phòng video Trợ lý 10 → ứng dụng gợi ý/tự chọn
nhân sự còn hạn mức theo năng lực và độ quen nhân vật/chủ đề; hết hạn mức thì
chỉ định Muse khác. Gói nhất quán đi theo việc khi chuyển người: ảnh tham chiếu
nhân vật, brief nguyên văn, kịch bản/phân cảnh, prompt chuẩn, giọng/thoại,
chữ/phụ đề, phong cách và QC.

## Chức năng v1

Dashboard; bảng việc pipeline 8 bước tạo/sửa/chuyển trạng thái; nhân sự và hạn mức
Staff/QuotaLog; chi tiết việc; thư viện chuẩn; báo cáo từ dữ liệu thật; việc chờ ní quyết.

Pipeline: Nhận yêu cầu → Phân công → Brief sản xuất → Sản xuất → QC nội bộ →
Nộp Drive → Leo kiểm chứng & báo ní → Cập nhật sổ/Hoàn thành.

## Bảo mật

Không đưa thông tin tiền/giá công khai. Bí mật chỉ qua kho bảo mật/thẻ duyệt,
không qua chat, memory, file thường hay log. Đăng nhập bằng PIN theo vai trò; máy chủ kiểm tra quyền theo vai trò.
PIN chỉ lưu trong biến môi trường Vercel.

## Kiểm tra

```bash
npm test
npm run check
```

Chỉ push/merge khi CI, kiểm tra cú pháp và test xanh thật, nhánh đã cập nhật.
Deploy production và migration cần phê duyệt riêng theo Chuẩn đội Code v1.

## Mô hình trung tâm qua Leo

Ní bảo Leo → Leo chuyển Trưởng phòng video → Trưởng phòng quyết phân công/xoay
hạn mức/QC trên ứng dụng → Leo tự động chuyển việc kèm gói nhất quán tới nhân sự
được chỉ định qua kết nối Leo ↔ nhân sự, nhận báo cáo và chuyển lại Trưởng phòng
→ Leo báo ní kết quả. Muse mới chỉ kết nối 1 lần với Leo và khai báo
hồ sơ/hạn mức/ngày reset trên ứng dụng là vào vòng phân công. Hạn mức chưa có
số/reset chính xác hiển thị “chưa xác minh”, không coi số seed là sổ thật.

## Ứng dụng trung tâm tự nhận việc

Nhân sự Muse onboarding 1 lần bằng mã mời trên ứng dụng, nhận PIN/token riêng,
tự kiểm tra hàng chờ của chính mình, nhận/khóa việc được chỉ định, nộp Drive và
báo giây dùng/còn/reset + link/thời lượng/QC trên ứng dụng. Không cần kết nối
thủ công Muse↔Muse với Leo hay Trưởng phòng. Mã mời onboarding lưu trong biến
môi trường `ONBOARDING_CODE` của Vercel.
