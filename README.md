# Ứng Dụng Đối Chiếu Giao Nhận Nguyên Liệu – Xí Nghiệp & Kho

Web App (Google Apps Script) lưu dữ liệu trực tiếp về Google Sheets, phục vụ nhập liệu giao nhận theo ca (Ca 1 / Ca 2) cho 4 xưởng **F1, F3, F4, F5**, đối chiếu xác nhận & khóa số liệu 2 chiều giữa **Xí nghiệp** và **4 Thủ kho phụ trách 4 mảng**.

---

## 📄 Google Sheets Đã Tạo & Chuẩn Hóa

- **File Google Sheets dữ liệu chính:** `ĐỐI CHIẾU GIAO NHẬN NGUYÊN LIỆU – XÍ NGHIỆP & KHO`
  - Link: `https://docs.google.com/spreadsheets/d/1k6V-2C6FcHcnNuGTVHCVVisfE8lnsk65zWBn9lw4rRs/edit`
  - Gồm 5 tab:
    1. `DANH_MUC_NVL`: 275 mặt hàng từ file theo dõi cũ đã dò ghép **Mã hàng hoá MISA** (209 dòng xác định chính xác, 66 dòng chưa rõ xuất xứ/khách hàng để trống kèm ghi chú đối chiếu).
    2. `GIAO_NHAN_CA`: Nhật ký giao nhận chi tiết theo Ngày, Ca 1/Ca 2, Xưởng F1/F3/F4/F5, trạng thái khóa & đề xuất sửa.
    3. `TONG_HOP_NGAY`: Tự động tổng hợp từ `GIAO_NHAN_CA` theo từng xưởng và Tổng cả Xí nghiệp.
    4. `LICH_SU_SUA`: Audit Log ghi vết bất biến mọi thao tác nhập, xác nhận khóa, đề xuất sửa và đồng ý mở khóa.
    5. `USERS`: Danh sách tài khoản phân quyền (Admin, 2 tài khoản Xí nghiệp, 4 Thủ kho phụ trách 4 mảng: `Nguyên liệu`, `Phụ gia`, `Sản phẩm`, `Bao bì`).

---

## 🚀 Hướng Dẫn Triển Khai Lên Google Apps Script (Giống Ứng Dụng Theo Dõi Thiết Bị)

### Bước 1: Mở Apps Script gắn với Google Sheet
1. Mở file Google Sheets: `https://docs.google.com/spreadsheets/d/1k6V-2C6FcHcnNuGTVHCVVisfE8lnsk65zWBn9lw4rRs/edit`
2. Trên thanh menu, chọn **Tiện ích mở rộng (Extensions) ➔ Apps Script**.
3. Đặt tên dự án: `Đối Chiếu Giao Nhận Nguyên Liệu`.

### Bước 2: Copy mã nguồn từ thư mục `apps-script/`
- Vào **Cài đặt dự án (Project Settings)**, tích chọn *"Hiển thị tệp kê khai appsscript.json trong trình chỉnh sửa"*, dán nội dung file `apps-script/appsscript.json`.
- Dán nội dung `apps-script/Code.gs` vào file `Code.gs`.
- Tạo 4 file HTML (bấm dấu `+ ➔ HTML`) đặt tên chính xác và dán nội dung tương ứng:
  - `Index` ← `apps-script/Index.html`
  - `Styles` ← `apps-script/Styles.html`
  - `JsCore` ← `apps-script/JsCore.html`
  - `JsViews` ← `apps-script/JsViews.html`

### Bước 3: Chạy khởi tạo & Cấp quyền
1. Chọn hàm `setupApp` và nhấn **Chạy (Run)** để cấp quyền truy cập Google Sheets.
2. Vào tab `USERS` trên Google Sheets (hoặc đăng nhập Web App bằng tài khoản Admin `minhtu104000@gmail.com` / `Admin@123`) để thay email thật cho 1–2 tài khoản Xí nghiệp và 3–4 tài khoản Thủ kho.

### Bước 4: Triển khai Web App
1. Chọn **Triển khai (Deploy) ➔ Tùy chọn triển khai mới (New deployment)**.
2. Chọn loại **Ứng dụng web (Web app)**:
   - **Thực thi dưới tên (Execute as):** `Tôi (User deploying)`
   - **Người có quyền truy cập (Who has access):** `Bất kỳ ai (Anyone)`
3. Nhấn **Triển khai (Deploy)** và gửi đường link Web App cho Xí nghiệp & Bộ phận Kho sử dụng.

---

## 💻 Chạy Thử Nghiệm Ngay Trên Máy Tính (Local)

```powershell
cd G:\App CFC\Quản lý nguyên liệu sản xuất
node server.js
```
Mở trình duyệt tại **`http://localhost:3001`** và thử đăng nhập bằng các tài khoản mẫu (mật khẩu đều là `123`):
- **Admin:** `admin@congty.com`
- **Xí nghiệp:** `xinghiep1@congty.com`
- **Thủ kho Nguyên liệu:** `kho.nguyenlieu@congty.com`
- **Thủ kho Phụ gia:** `kho.phugia@congty.com`
- **Thủ kho Sản phẩm:** `kho.sanpham@congty.com`
- **Thủ kho Bao bì:** `kho.baobi@congty.com`

