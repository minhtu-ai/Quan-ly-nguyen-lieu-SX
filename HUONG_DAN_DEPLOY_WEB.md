# Hướng Dẫn Deploy Lên Vercel (`.vercel.app`) & Tự Động Cập Nhật Code

Toàn bộ mã nguồn đã được cấu hình sẵn giống hệt ứng dụng **Theo dõi thiết bị xưởng bột giặt** tại:
`G:\App CFC\Quản lý nguyên liệu sản xuất`

---

## Thông tin đã tạo sẵn & liên kết tự động

- **Google Sheets lưu dữ liệu:**
  `https://docs.google.com/spreadsheets/d/1k6V-2C6FcHcnNuGTVHCVVisfE8lnsk65zWBn9lw4rRs/edit`
- **Google Apps Script (API Bridge gắn trực tiếp với Sheet trên):**
  - Script Editor: `https://script.google.com/d/1Gl9A05QcDygJEuDPHq_1Y1vh8XznQ712CmVzOBtDDSVHxI-Y_jKhXreP/edit`
  - Deployment ID: `AKfycbxcfkz3mMtm1BUkCS9x07SMOKiIeBgV1UrXFe75jn6ZPDQ-DjfgiuNEkyQbxO6LParLRg`
  - Web App URL (đã gắn sẵn vào `api/[action].js`):
    `https://script.google.com/macros/s/AKfycbxcfkz3mMtm1BUkCS9x07SMOKiIeBgV1UrXFe75jn6ZPDQ-DjfgiuNEkyQbxO6LParLRg/exec`

---

## 3 Bước kích hoạt lần đầu (chỉ làm 1 lần duy nhất, mất ~2 phút)

### Bước 1: Cấp quyền cho Google Apps Script (để Vercel đọc/ghi được Google Sheets)
1. Mở link Script Editor: `https://script.google.com/d/1Gl9A05QcDygJEuDPHq_1Y1vh8XznQ712CmVzOBtDDSVHxI-Y_jKhXreP/edit`
2. Chọn hàm `setupApp` trên thanh công cụ và bấm **Chạy (Run)** ➔ **Xem lại quyền** ➔ Chọn tài khoản Google của bạn ➔ **Nâng cao (Advanced)** ➔ **Đi tới ... (không an toàn)** ➔ **Cho phép (Allow)**.
3. *(Xong bước này, cầu nối API đã sẵn sàng đọc/ghi 2 chiều vào Google Sheets!)*

### Bước 2: Đẩy mã nguồn lên GitHub (`minhtu-ai`)
1. Vào [github.com/new](https://github.com/new) tạo repository mới tên: **`Quan-ly-nguyen-lieu-SX`** (để Private hoặc Public đều được, **không** tích Add README).
2. Mở PowerShell tại thư mục `G:\App CFC\Quản lý nguyên liệu sản xuất` và chạy:
   ```powershell
   git remote add origin https://github.com/minhtu-ai/Quan-ly-nguyen-lieu-SX.git
   git push -u origin main
   ```

### Bước 3: Kết nối Vercel để có tên miền `.vercel.app` & tự động deploy
1. Vào [vercel.com/new](https://vercel.com/new) (đăng nhập bằng GitHub `minhtu-ai`).
2. Bấm **Import** repository **`Quan-ly-nguyen-lieu-SX`**.
3. Giữ nguyên cấu hình mặc định (Vercel tự đọc `vercel.json`: `npm run build` ➔ `public`) và bấm **Deploy**.
4. Sau ~30 giây, bạn sẽ nhận được đường link chính thức dạng:
   **`https://quan-ly-nguyen-lieu-sx.vercel.app`**

---

## Cơ chế tự động cập nhật đồng bộ cả 3 nền tảng khi có thay đổi code

Từ nay trở đi, mỗi khi bạn sửa bất kỳ file nào trong `G:\App CFC\Quản lý nguyên liệu sản xuất`:
- **Cách 1 (Khuyên dùng):** Nhấp đúp file **`CapNhat_Web.bat`**.
- **Cách 2:** Chạy `git push` (đã cài sẵn hook `.git/hooks/pre-push`).

Hệ thống sẽ **tự động thực hiện trọn gói**:
1. Chạy `npm run build` đóng gói `public/index.html` và kiểm tra lỗi cú pháp JS.
2. Đẩy code lên **GitHub** (`origin main`).
3. **Vercel** tự động phát hiện commit mới trên GitHub và cập nhật bản mới lên tên miền `.vercel.app` sau ~30 giây.
4. **`clasp`** tự động đẩy `Code.gs` lên **Google Apps Script** và cập nhật đúng Deployment ID hiện tại (giữ nguyên URL cầu nối).
