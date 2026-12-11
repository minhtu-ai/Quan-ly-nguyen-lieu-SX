/**
 * Tự động theo dõi thay đổi code trong apps-script/ và api/:
 * Sau khi bạn lưu file (3 giây không có thay đổi mới), script tự động:
 *   1. Build & kiểm tra cú pháp (npm run build)
 *   2. Commit & đẩy lên GitHub -> Vercel tự động cập nhật .vercel.app (~30 giây)
 *   3. Cập nhật Google Apps Script (nếu thay đổi Code.gs / appsscript.json)
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const WATCH_DIRS = ['apps-script', 'api'];
let timer = null;
let running = false;
let changedGas = false;

function run(cmd) {
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

function syncAll() {
  if (running) return;
  running = true;
  const needGas = changedGas;
  changedGas = false;
  const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 16);
  try {
    console.log(`\n[${now}] Phát hiện thay đổi code -> Bắt đầu tự động cập nhật...`);
    run('npm run build');
    const st = execSync('git status -s', { cwd: ROOT }).toString().trim();
    if (st) {
      run('git add -A');
      run(`git commit -m "Auto update ${now}"`);
      run('git push origin main --no-verify');
      console.log('Đã đẩy lên GitHub -> Vercel sẽ tự cập nhật sau ~30 giây.');
    }
    if (needGas) {
      run(`npm run gas:update -- "Auto update ${now}"`);
    }
    console.log('✅ Đồng bộ tự động hoàn tất!\n');
  } catch (err) {
    console.error('❌ Lỗi tự động cập nhật:', err.message);
  } finally {
    running = false;
  }
}

WATCH_DIRS.forEach(dir => {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return;
  fs.watch(full, { recursive: true }, (ev, filename) => {
    if (!filename) return;
    if (filename.endsWith('Code.gs') || filename.endsWith('appsscript.json')) changedGas = true;
    clearTimeout(timer);
    timer = setTimeout(syncAll, 3000);
  });
});

console.log('🔄 Đang bật chế độ TỰ ĐỘNG CẬP NHẬT cho:', WATCH_DIRS.join(', '));
console.log('   Cứ lưu file thay đổi là tự động đẩy GitHub -> Vercel & Apps Script.');
console.log('   Nhấn Ctrl+C để dừng.');
