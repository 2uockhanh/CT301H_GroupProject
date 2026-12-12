# CT301H_GroupProject

# Điều cần làm:
1. Tạo OAuth Credentials trên Google Cloud Console
+ Đăng nhập vào Google Cloud Console
+ Vào Google Auth Platform -> Clients -> Chọn Create Clients
+ Chọn Application Type -> Đặt tên Client -> Thêm URI cho Authorized JavaScript origins (http://localhost:3000/) và Authorized redirect URIs (http://localhost:3000/auth/google/callback) -> Chọn Create -> Hiện lên cửa sổ OAuth client created -> Kéo xuống tải file JSON về để dùng lâu dài
+ Sau đó, vào Data Access -> Chọn Add or remove scopes -> Chọn 3 cái scope đầu tiên (.../auth/userinfo.email, .../auth/userinfo.profile, openid) -> Chọn Update

2. Điền giá trị vào file .env
+ Copy .env.example ra 1 file mới, đặt tên là .env
+ Thêm client_id và client_secrect lấy từ file JSON đã tải vào các biến tương ứng của nó
+ Ở biến SESSION_SECRET, có thể tự tạo từ trang https://generate-random.org/session-secrets

3. Tạo giao diện Đăng nhập lúc bắt đầu, Trang chủ sau khi đăng nhập thành công ở thư mục frontend (chạy thử file app.js trong thư mục backend trước để hiểu cách hoạt động)
+ Vào thư mục backend, chạy lệnh:
"""
npm run start
"""
+ Sau đó, truy cập đường dẫn: http://localhost:3000/

# Tham khảo:
- GeeksforGeeks: https://www.geeksforgeeks.org/web-tech/introduction-to-oauth-for-apis/
