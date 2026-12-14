# CT301H_GroupProject

## Điều cần làm

### 1. Tạo OAuth Credentials trên Google Cloud Console

- Đăng nhập vào Google Cloud Console.
- Vào Google Auth Platform → Clients → chọn Create Clients.
- Chọn Application Type, đặt tên Client, thêm URI cho Authorized JavaScript origins (`http://localhost:3000/`) và Authorized redirect URIs (`http://localhost:3000/auth/google/callback`), rồi chọn Create. Khi OAuth client được tạo, tải file JSON về để dùng lâu dài.
- Sau đó, vào Data Access → Add or remove scopes → thêm quyền email và profile (`.../auth/userinfo.email`, `.../auth/userinfo.profile`) → chọn Update. Backend hiện yêu cầu hai scope này.

### 2. Điền giá trị vào file `.env`

- Copy `.env.example` ra một file mới, đặt tên là `.env`.
- Thêm `client_id` và `client_secret` lấy từ file JSON đã tải vào các biến tương ứng.
- Ở biến `SESSION_SECRET`, có thể tự tạo giá trị ngẫu nhiên.

### 3. Tạo giao diện đăng nhập và trang chủ

Tạo giao diện đăng nhập lúc bắt đầu và trang chủ sau khi đăng nhập thành công ở thư mục `frontend`. Có thể chạy thử `app.js` trong thư mục `backend` trước để hiểu cách hoạt động.

Trong thư mục `backend`, chạy:

```bash
npm run start
```

Sau đó, truy cập <http://localhost:3000/>.

### Tham khảo ban đầu

- GeeksforGeeks: <https://www.geeksforgeeks.org/web-tech/introduction-to-oauth-for-apis/>


## Mục tiêu

Xây dựng một mô hình đăng nhập một lần (SSO) cho hai website mẫu:

- **NEXUS — Website A / trung tâm đăng nhập:** nhận diện người dùng qua Google OAuth 2.0 và giữ phiên đăng nhập tại NEXUS.
- **Research Portal — Website B / ứng dụng nhận SSO:** chuyển người dùng đến NEXUS, đổi mã SSO dùng một lần ở backend, sau đó tạo phiên riêng cho Website B.

Google là nhà cung cấp danh tính bên ngoài. NEXUS là trung tâm SSO của mô hình nhóm. Website B không nhận Google Client Secret và không dùng chung cookie phiên với Website A.

## Luồng đăng nhập

1. Người dùng đăng nhập Google tại NEXUS. Google trả về profile qua callback của Website A.
2. Người dùng mở Website B. B kiểm tra phiên NEXUS: nếu đã đăng nhập thì tự hoàn tất SSO; nếu chưa, B hiện trang đăng nhập để người dùng chủ động bấm tiếp tục.
3. NEXUS tạo mã ngẫu nhiên, thời hạn 60 giây, dùng một lần và chuyển trình duyệt về callback nội bộ của Website B.
4. Backend Website B kiểm tra `state`, gửi mã tới NEXUS qua kênh server-to-server, nhận profile và tạo phiên riêng.
5. Website B trả người dùng về dashboard. Dashboard chỉ được gửi khi phiên Website B hợp lệ.

Đây là **mô hình SSO demo tự xây**: nhóm thực hành Google OAuth 2.0 để xác thực người dùng tại NEXUS, sau đó dùng mã SSO nội bộ nối hai website. Nhóm kiểm thử thực tế mô hình OAuth này; các loại SSO khác chỉ trình bày về nguyên lý trong phần lý thuyết và báo cáo.

## Cấu hình Google OAuth

Tạo OAuth Client loại **Web application** trên Google Cloud Console:

- Authorized JavaScript origin: `http://localhost:3000`
- Authorized redirect URI: `http://localhost:3000/auth/google/callback`

Website B dùng callback nội bộ `http://localhost:3001/auth/callback`; callback này **không** đăng ký với Google vì Google chỉ quay về NEXUS.

## Cấu hình môi trường

1. Sao chép `backend/.env.example` thành `backend/.env`.
2. Điền `CLIENT_ID`, `CLIENT_SECRET` và `CALLBACK_URL` từ OAuth Client.
3. Tạo ba giá trị bí mật ngẫu nhiên riêng cho `SESSION_SECRET`, `APP2_SESSION_SECRET`, `SSO_SHARED_SECRET`. Không commit `backend/.env`.
4. Khi chạy cùng máy, giữ `APP_A_URL` và `APP_B_URL` mặc định.
5. Để dùng backend MongoDB của nhóm, điền `MONGODB_URI` do trưởng nhóm cung cấp và giữ `MONGODB_DB_NAME=SSO`. Không tự đoán URI hoặc dùng mật khẩu của người khác. Nếu `MONGODB_URI` để trống, bản demo mới chỉ dùng dữ liệu trong bộ nhớ và không lưu người dùng/phiên vào MongoDB.

Các biến `APP2_SESSION_SECRET` và `SSO_SHARED_SECRET` có fallback về `SESSION_SECRET` để file `.env` cũ vẫn chạy, nhưng nên tạo secret riêng trước khi demo.

## Chạy ứng dụng

Trong terminal, tại thư mục `backend`:

```bash
npm install
npm run start
```

Lệnh chạy ở chế độ theo dõi: terminal tiếp tục mở khi backend hoạt động, tự khởi động lại khi sửa file backend và dừng khi nhấn `Ctrl+C`.

Mở hai website trong cùng trình duyệt:

- NEXUS: `http://localhost:3000/`
- Research Portal: `http://localhost:3001/`

Để demo luồng SSO tự động, đăng nhập Google ở NEXUS trước rồi mở Website B; B sẽ vào dashboard mà không yêu cầu xác thực lại. Để demo bắt đầu từ B, hãy đăng xuất khỏi NEXUS rồi mở B; B sẽ hiện trang đăng nhập. Bấm **Continue with NEXUS**, đăng nhập Google nếu được yêu cầu, rồi xác nhận trình duyệt quay về dashboard B.

Nếu phiên NEXUS chưa tồn tại, trang gốc B sẽ kiểm tra SSO rồi hiện trang đăng nhập thay vì tự mở màn hình chọn tài khoản Google. Trang này cũng truy cập được tại `http://localhost:3001/signin`.

## Kiểm thử tối thiểu

- Đăng nhập trực tiếp tại NEXUS và kiểm tra tên/email.
- Đã đăng nhập NEXUS → mở Website B → xác nhận vào dashboard mà không cần đăng nhập Google lại.
- Chưa đăng nhập NEXUS → mở Website B → xác nhận trang đăng nhập B hiện ra; bấm tiếp tục, hoàn tất Google login và xác nhận được chuyển về dashboard B.
- Có phiên NEXUS nhưng chưa có phiên B → mở Website B → xác nhận tự động vào dashboard B.
- Mã SSO sai, hết hạn hoặc đã dùng lại → xác nhận bị từ chối.
- Logout B → xác nhận phiên B kết thúc và trang `/signin` hiện ra; phiên NEXUS vẫn còn. B chỉ đăng nhập lại B sau khi người dùng bấm tiếp tục.
- Logout NEXUS không hủy phiên B đã tạo trước đó; Single Logout chưa nằm trong phạm vi demo.

## Lưu trữ người dùng và phiên

- Khi có `MONGODB_URI`, backend kết nối MongoDB, lưu người dùng Google theo mã định danh Google trong collection `users`, và lưu phiên NEXUS/Website B vào hai collection phiên riêng trong database `SSO`.
- Khi chưa có `MONGODB_URI`, chỉ phần người dùng và session dùng bộ nhớ để chạy demo cục bộ; khởi động lại backend sẽ xóa dữ liệu này. Mã SSO ngắn hạn giữa hai website luôn nằm trong bộ nhớ.

## Giới hạn của bản demo

- Mã SSO NEXUS ↔ B là cơ chế nội bộ phục vụ minh họa; hai ứng dụng chưa dùng chung một hệ thống IdP tiêu chuẩn.
- Đây là demo chạy local. Nếu triển khai ra môi trường thật, cần HTTPS, session store bền vững và quản lý bí mật riêng cho từng thành phần.

## Tài liệu tham khảo

- OAuth 2.0 (RFC 6749): <https://datatracker.ietf.org/doc/html/rfc6749>
- Express session: <https://expressjs.com/en/resources/middleware/session/>
- GeeksforGeeks — Introduction to OAuth for APIs: <https://www.geeksforgeeks.org/web-tech/introduction-to-oauth-for-apis/>
