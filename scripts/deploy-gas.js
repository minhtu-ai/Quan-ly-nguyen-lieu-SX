/**
 * Tự động đẩy apps-script/Code.gs lên Google Apps Script và cập nhật đúng Deployment ID đang dùng trên Vercel.
 */
const { execSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DEPLOYMENT_ID = 'AKfycbxcfkz3mMtm1BUkCS9x07SMOKiIeBgV1UrXFe75jn6ZPDQ-DjfgiuNEkyQbxO6LParLRg';
const descArg = process.argv.slice(2).join(' ').trim();
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
const description = descArg || `Auto update ${stamp}`;

function run(cmd) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

try {
  console.log('=== 1/2. Đẩy Code.gs lên Google Apps Script ===');
  run('npx clasp push --force');

  console.log('\n=== 2/2. Phát hành phiên bản mới cho Web App (giữ nguyên URL hiện tại) ===');
  run(`npx clasp deploy -i ${DEPLOYMENT_ID} -d "${description.replace(/"/g, "'")}"`);

  console.log('\n✅ Đã cập nhật Google Apps Script thành công!');
} catch (err) {
  console.error('\n❌ Cập nhật Google Apps Script thất bại.');
  console.error('Nếu chưa đăng nhập hoặc chưa bật API, hãy:');
  console.error('  1. Bật Google Apps Script API tại: https://script.google.com/home/usersettings');
  console.error('  2. Chạy: npx clasp login');
  process.exit(1);
}
