/**
 * Ghi/cập nhật tập tin bảo mật nội bộ TAI_KHOAN_MAT_KHAU.md mỗi khi có thay đổi tài khoản hoặc mật khẩu.
 * File này đã nằm trong .gitignore nên không bao giờ bị push lên GitHub/Vercel.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'TAI_KHOAN_MAT_KHAU.md');

function roleText(role) {
  if (role === 'admin') return '`admin` (Toàn quyền)';
  if (role === 'xi_nghiep') return '`xi_nghiep` (Nhập liệu)';
  if (role === 'kho') return '`kho` (Xác nhận & Khóa)';
  return '`' + (role || 'viewer') + '`';
}

function writeAccountsFile(users) {
  const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 16);
  const rows = (users || []).map((u, idx) => {
    const pw = u.password
      ? (String(u.password).startsWith('sha256:') ? '*(Đã mã hóa trên Sheet)*' : '`' + u.password + '`')
      : '*(Chưa đổi)*';
    const st = u.active === false ? 'Vô hiệu hóa' : 'Hoạt động';
    return `| ${idx + 1} | \`${u.email}\` | ${pw} | ${u.name || ''} | ${roleText(u.role)} | ${u.domain || 'Tất cả'} | ${st} |`;
  });

  const md = `# Danh Sách Tài Khoản & Mật Khẩu – Đối Chiếu Nguyên Liệu (BẢO MẬT NỘI BỘ)

> **Lưu ý bảo mật:** Tập tin này đã được thêm vào \`.gitignore\` nên **chỉ lưu nội bộ trên máy tính này**, tuyệt đối **không** bị đẩy lên GitHub hay Vercel.
>
> - **Web App:** https://quan-ly-nguyen-lieu-sx.vercel.app/
> - **Google Sheets (tab \`USERS\`):** https://docs.google.com/spreadsheets/d/1k6V-2C6FcHcnNuGTVHCVVisfE8lnsk65zWBn9lw4rRs/edit
> - **Cập nhật gần nhất:** ${now}

---

## Bảng Tài Khoản & Phân Quyền

| STT | Email đăng nhập | Mật khẩu | Họ tên | Bộ phận / Quyền | Mảng phụ trách | Trạng thái |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: |
${rows.join('\n')}

---

## Cách cập nhật khi thay đổi tài khoản / mật khẩu

1. **Khi thêm/sửa tài khoản hoặc đổi mật khẩu trên Web App local (\`server.js\`):** Tập tin này sẽ **tự động được cập nhật ngay**.
2. **Khi chỉnh sửa trực tiếp trên tab \`USERS\` của Google Sheets:** Chạy \`npm run sync:accounts\` tại thư mục dự án.
3. **Khi quên mật khẩu trên Web App online:** Mở tab \`USERS\` trên Google Sheets, xóa chuỗi \`sha256:...\` ở cột **Mật khẩu** và gõ mật khẩu mới dạng chữ thường.
`;
  fs.writeFileSync(OUT_FILE, md, 'utf8');
  return OUT_FILE;
}

if (require.main === module) {
  const storePath = path.join(ROOT, 'local_store.json');
  if (fs.existsSync(storePath)) {
    const store = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    if (Array.isArray(store.users) && store.users.length) {
      writeAccountsFile(store.users);
      console.log('Đã đồng bộ TAI_KHOAN_MAT_KHAU.md từ local_store.json (' + store.users.length + ' tài khoản).');
      process.exit(0);
    }
  }
  console.log('Không tìm thấy local_store.json mới hơn; giữ nguyên TAI_KHOAN_MAT_KHAU.md hiện tại.');
}

module.exports = { writeAccountsFile };
