/**
 * Server chạy thử nghiệm cục bộ (Local Preview) cho Web App Đối chiếu Nguyên liệu.
 * Giả lập hoàn toàn API của Google Apps Script (Code.gs) trên localhost:3001.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { writeAccountsFile } = require('./scripts/sync-accounts');

const PORT = process.env.PORT || 3001;
const DIR = __dirname;
const APPS_SCRIPT_DIR = path.join(DIR, 'apps-script');
const STORE_FILE = path.join(DIR, 'local_store.json');

const STATUS = {
  PENDING: 'Chờ xác nhận',
  LOCKED: 'Đã khóa',
  REQ_EDIT_XN: 'Chờ Kho đồng ý sửa',
  REQ_EDIT_KHO: 'Chờ XN đồng ý sửa'
};

// Nạp danh mục 486 mặt hàng chuẩn hóa từ file GGS MISA
const CATALOG = JSON.parse(fs.readFileSync(path.join(DIR, 'data', 'misa_catalog.json'), 'utf8'));

const DEFAULT_USERS = [
  { email: 'admin@congty.com', password: '123', name: 'Quản trị viên', role: 'admin', domain: 'Tất cả', active: true },
  { email: 'xinghiep1@congty.com', password: '123', name: 'Thống kê Xí nghiệp 1', role: 'xi_nghiep', domain: 'Tất cả', active: true },
  { email: 'xinghiep2@congty.com', password: '123', name: 'Thống kê Xí nghiệp 2', role: 'xi_nghiep', domain: 'Tất cả', active: true },
  { email: 'kho.nguyenlieu@congty.com', password: '123', name: 'Thủ kho Nguyên liệu', role: 'kho', domain: 'Nguyên liệu', active: true },
  { email: 'kho.phugia@congty.com', password: '123', name: 'Thủ kho Phụ gia', role: 'kho', domain: 'Phụ gia', active: true },
  { email: 'kho.sanpham@congty.com', password: '123', name: 'Thủ kho Sản phẩm', role: 'kho', domain: 'Sản phẩm', active: true },
  { email: 'kho.baobi@congty.com', password: '123', name: 'Thủ kho Bao bì', role: 'kho', domain: 'Bao bì', active: true },
  { email: 'quanlykho@congty.com', password: '123', name: 'Quản lý kho', role: 'viewer', domain: 'Tất cả', active: true },
  { email: 'chunhiemkho@congty.com', password: '123', name: 'Chủ nhiệm kho', role: 'viewer', domain: 'Tất cả', active: true }
];

let store = { users: DEFAULT_USERS, records: [], logs: [] };
if (fs.existsSync(STORE_FILE)) {
  try { store = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')); } catch (e) {}
} else {
  // Tạo vài dòng dữ liệu mẫu để test ngay
  const today = new Date().toISOString().slice(0, 10);
  store.records = [
    {
      id: 'GN-DEMO-01', date: today, shift: 'Ca 1', workshop: 'F1',
      itemCode: '02.4033', itemName: '- DAP 18-46 đen/vàng (BH)', domain: 'Nguyên liệu', unit: 'Tấn',
      qty: 18.5, txType: 'Nhận', note: 'Giao đầu ca 1',
      createdBy: 'Thống kê Xí nghiệp 1 (xinghiep1@congty.com)', createdAt: today + ' 07:30:00',
      status: STATUS.PENDING, confirmedBy: '', lockedAt: '', editReqBy: '', editReason: '', proposedQty: null, resolvedBy: '', updatedAt: today + ' 07:30:00'
    },
    {
      id: 'GN-DEMO-02', date: today, shift: 'Ca 1', workshop: 'F1',
      itemCode: '02.0077', itemName: '- Chất chống vón NS-CV 205', domain: 'Phụ gia', unit: 'Tấn',
      qty: 0.34, txType: 'Nhận', note: '2 phuy',
      createdBy: 'Thống kê Xí nghiệp 1 (xinghiep1@congty.com)', createdAt: today + ' 08:00:00',
      status: STATUS.LOCKED, confirmedBy: 'Thủ kho Phụ gia (kho.phugia@congty.com)', lockedAt: today + ' 08:45:00',
      editReqBy: '', editReason: '', proposedQty: null, resolvedBy: '', updatedAt: today + ' 08:45:00'
    },
    {
      id: 'GN-DEMO-03', date: today, shift: 'Ca 2', workshop: 'F5',
      itemCode: '02.3013', itemName: 'Bao 12.13 XQH XK - 50kg (bộ)', domain: 'Bao bì', unit: 'Bộ',
      qty: 5000, txType: 'Nhận', note: 'Xuất đóng hàng XK',
      createdBy: 'Thống kê Xí nghiệp 1 (xinghiep1@congty.com)', createdAt: today + ' 14:10:00',
      status: STATUS.PENDING, confirmedBy: '', lockedAt: '', editReqBy: '', editReason: '', proposedQty: null, resolvedBy: '', updatedAt: today + ' 14:10:00'
    }
  ];
  saveStore();
}

function saveStore() {
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function nowStr() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function getUser(token) {
  const email = String(token || '').replace('local-tok-', '');
  const u = store.users.find(x => x.email === email && x.active !== false);
  if (!u) throw new Error('SESSION_EXPIRED');
  return { email: u.email, name: u.name, role: u.role, domain: u.domain };
}

function canKho(user, domain) {
  if (user.role === 'admin') return true;
  if (user.role !== 'kho') return false;
  if (!user.domain || user.domain === 'Tất cả') return true;
  return user.domain.toLowerCase() === String(domain || '').toLowerCase();
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/' || url.pathname === '/index.html') {
    let html = fs.readFileSync(path.join(APPS_SCRIPT_DIR, 'Index.html'), 'utf8');
    html = html.replace("<?!= include('Styles'); ?>", () => fs.readFileSync(path.join(APPS_SCRIPT_DIR, 'Styles.html'), 'utf8'));
    html = html.replace("<?!= include('JsCore'); ?>", () => fs.readFileSync(path.join(APPS_SCRIPT_DIR, 'JsCore.html'), 'utf8'));
    html = html.replace("<?!= include('JsViews'); ?>", () => fs.readFileSync(path.join(APPS_SCRIPT_DIR, 'JsViews.html'), 'utf8'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }

  if (url.pathname === '/huong-dan.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(DIR, 'HUONG_DAN_SU_DUNG_APP.html'), 'utf8'));
    return;
  }

  if (url.pathname.startsWith('/huong-dan-images/')) {
    const imgName = path.basename(url.pathname);
    const imgPath = path.join(DIR, 'huong-dan-images', imgName);
    if (fs.existsSync(imgPath)) {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(fs.readFileSync(imgPath));
      return;
    }
  }

  if (url.pathname.startsWith('/api/')) {
    const action = url.pathname.replace('/api/', '');
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      let args = [];
      try { args = JSON.parse(body || '[]'); } catch (e) {}
      try {
        let result = null;
        if (action === 'apiLogin') {
          const [email, pw] = args;
          const u = store.users.find(x => x.email.toLowerCase() === String(email || '').toLowerCase() && x.password === pw && x.active !== false);
          if (!u) throw new Error('Email không có quyền truy cập hoặc mật khẩu không đúng.');
          result = { token: 'local-tok-' + u.email, user: { email: u.email, name: u.name, role: u.role, domain: u.domain } };
        } else if (action === 'apiMe') {
          result = getUser(args[0]);
        } else if (action === 'apiLogout') {
          result = true;
        } else if (action === 'apiChangePassword') {
          const u = getUser(args[0]);
          const target = store.users.find(x => x.email === u.email);
          if (target.password !== args[1]) throw new Error('Mật khẩu hiện tại không đúng.');
          target.password = args[2];
          saveStore();
          try { writeAccountsFile(store.users); } catch (e) {}
          result = true;
        } else if (action === 'apiGetData') {
          const u = getUser(args[0]);
          const isScopedKho = (u.role === 'kho' && u.domain && u.domain !== 'Tất cả');
          result = {
            user: u,
            catalog: isScopedKho ? CATALOG.filter(c => canKho(u, c.domain)) : CATALOG,
            records: isScopedKho ? store.records.filter(r => canKho(u, r.domain)) : store.records,
            logs: isScopedKho ? store.logs.filter(l => canKho(u, l.domain)) : store.logs,
            users: u.role === 'admin' ? store.users.map(x => ({ email: x.email, name: x.name, role: x.role, domain: x.domain, active: x.active })) : [],
            links: u.role === 'admin' ? {
              mainSheet: 'https://docs.google.com/spreadsheets/d/1k6V-2C6FcHcnNuGTVHCVVisfE8lnsk65zWBn9lw4rRs/edit',
              catalogSheet: 'https://docs.google.com/spreadsheets/d/16ZokxgbCtZwTT3HadzOFTlyH_ecuPAFGzJLC_rejBDc/edit'
            } : {}
          };
        } else if (action === 'apiProtectSheets') {
          const u = getUser(args[0]);
          if (u.role !== 'admin') throw new Error('Chỉ Admin mới có quyền.');
          result = { ok: true };
        } else if (action === 'apiSyncCatalog') {
          const u = getUser(args[0]);
          if (u.role !== 'admin') throw new Error('Chỉ Admin mới có quyền.');
          result = { ok: true, count: CATALOG.length, catalog: CATALOG };
        } else if (action === 'apiAddEntries') {
          const u = getUser(args[0]);
          if (u.role !== 'xi_nghiep' && u.role !== 'admin') throw new Error('Chỉ Xí nghiệp mới có quyền nhập liệu.');
          const entries = args[1] || [];
          const now = nowStr();
          entries.forEach((e, i) => {
            let qty = Number(e.qty);
            if (e.txType === 'Trả kho' && qty > 0) qty = -qty;
            const id = 'GN' + Date.now() + '-' + i;
            const rec = {
              id, date: e.date, shift: e.shift, workshop: e.workshop,
              itemCode: e.itemCode || '', itemName: e.itemName, domain: e.domain || 'Nguyên liệu',
              unit: e.unit || 'Tấn', qty, txType: e.txType || 'Nhận', note: e.note || '',
              createdBy: u.name + ' (' + u.email + ')', createdAt: now,
              status: STATUS.PENDING, confirmedBy: '', lockedAt: '', editReqBy: '', editReason: '', proposedQty: null, resolvedBy: '', updatedAt: now
            };
            store.records.unshift(rec);
            store.logs.unshift({
              at: now, id, date: rec.date, shift: rec.shift, workshop: rec.workshop,
              itemCode: rec.itemCode, itemName: rec.itemName, domain: rec.domain,
              action: 'Nhập mới', oldQty: '', newQty: qty, note: rec.txType + (rec.note ? ' - ' + rec.note : ''), by: u.email
            });
          });
          saveStore();
          result = { ok: true, added: entries.length };
        } else if (action === 'apiEditPending') {
          const u = getUser(args[0]);
          const rec = store.records.find(r => r.id === args[1]);
          if (!rec || rec.status !== STATUS.PENDING) throw new Error('Dữ liệu đã khóa, không thể tự ý sửa!');
          const p = args[2] || {};
          const oldQty = rec.qty;
          let qty = Number(p.qty);
          if (isNaN(qty) || qty === 0) throw new Error('Số lượng không hợp lệ.');
          const txType = p.txType || rec.txType;
          if (txType === 'Trả kho' && qty > 0) qty = -qty;
          if (p.date) rec.date = p.date;
          if (p.shift) rec.shift = p.shift;
          if (p.workshop) rec.workshop = p.workshop;
          if (p.itemName) {
            rec.itemName = p.itemName;
            const cat = CATALOG.find(c => c.name === p.itemName);
            if (cat) { rec.itemCode = cat.code; rec.domain = cat.domain; rec.unit = cat.unit; }
          }
          rec.qty = qty; rec.txType = txType; rec.note = p.note !== undefined ? p.note : rec.note; rec.updatedAt = nowStr();
          store.logs.unshift({
            at: rec.updatedAt, id: rec.id, date: rec.date, shift: rec.shift, workshop: rec.workshop,
            itemCode: rec.itemCode, itemName: rec.itemName, domain: rec.domain,
            action: 'Sửa trước khi khóa', oldQty, newQty: qty, note: rec.note, by: u.email
          });
          saveStore();
          result = { ok: true };
        } else if (action === 'apiDeletePending') {
          const u = getUser(args[0]);
          const idx = store.records.findIndex(r => r.id === args[1]);
          if (idx < 0 || store.records[idx].status !== STATUS.PENDING) throw new Error('Dữ liệu đã khóa, không thể xóa!');
          const rec = store.records.splice(idx, 1)[0];
          store.logs.unshift({
            at: nowStr(), id: rec.id, date: rec.date, shift: rec.shift, workshop: rec.workshop,
            itemCode: rec.itemCode, itemName: rec.itemName, domain: rec.domain,
            action: 'Xóa trước khi khóa', oldQty: rec.qty, newQty: 0, note: 'Xóa dòng chờ xác nhận', by: u.email
          });
          saveStore();
          result = { ok: true };
        } else if (action === 'apiConfirmEntries') {
          const u = getUser(args[0]);
          if (u.role !== 'kho' && u.role !== 'admin') throw new Error('Chỉ Bộ phận Kho mới được Xác nhận & Khóa.');
          const ids = new Set(args[1] || []);
          const now = nowStr();
          let count = 0;
          store.records.forEach(r => {
            if (!ids.has(r.id) || r.status !== STATUS.PENDING) return;
            if (u.role === 'kho' && !canKho(u, r.domain)) {
              throw new Error('Bạn phụ trách mảng "' + u.domain + '", không thể xác nhận mảng "' + r.domain + '".');
            }
            r.status = STATUS.LOCKED;
            r.confirmedBy = u.name + ' (' + u.email + ')';
            r.lockedAt = now; r.updatedAt = now;
            count++;
            store.logs.unshift({
              at: now, id: r.id, date: r.date, shift: r.shift, workshop: r.workshop,
              itemCode: r.itemCode, itemName: r.itemName, domain: r.domain,
              action: 'Kho xác nhận & Khóa', oldQty: r.qty, newQty: r.qty, note: 'Đã đối chiếu khớp', by: u.email
            });
          });
          saveStore();
          result = { ok: true, count };
        } else if (action === 'apiRequestEdit') {
          const u = getUser(args[0]);
          const [_, id, proposedQty, reason] = args;
          const r = store.records.find(x => x.id === id);
          if (!r || r.status !== STATUS.LOCKED) throw new Error('Chỉ đề xuất sửa dòng Đã khóa.');
          if (u.role === 'kho' && !canKho(u, r.domain)) throw new Error('Bạn không phụ trách mảng ' + r.domain);
          if (!String(reason || '').trim()) throw new Error('Vui lòng nhập lý do chỉnh sửa.');
          const now = nowStr();
          r.status = (u.role === 'kho') ? STATUS.REQ_EDIT_KHO : STATUS.REQ_EDIT_XN;
          r.editReqBy = u.name + ' (' + u.email + ')';
          r.editReason = reason;
          r.proposedQty = Number(proposedQty);
          r.updatedAt = now;
          store.logs.unshift({
            at: now, id: r.id, date: r.date, shift: r.shift, workshop: r.workshop,
            itemCode: r.itemCode, itemName: r.itemName, domain: r.domain,
            action: 'Đề xuất mở khóa sửa', oldQty: r.qty, newQty: r.proposedQty, note: reason, by: u.email
          });
          saveStore();
          result = { ok: true };
        } else if (action === 'apiResolveEdit' || action === 'apiBatchResolveEdit') {
          const u = getUser(args[0]);
          const ids = action === 'apiBatchResolveEdit' ? (args[1] || []) : [args[1]];
          const approve = args[2];
          const note = args[3];
          const now = nowStr();
          let count = 0;
          ids.forEach(id => {
            const r = store.records.find(x => x.id === id);
            if (!r) return;
            const oldQty = r.qty;
            if (approve) {
              r.qty = r.proposedQty;
              r.status = STATUS.LOCKED;
              r.lockedAt = now; r.resolvedBy = u.name + ' (' + u.email + ')'; r.updatedAt = now;
              store.logs.unshift({
                at: now, id: r.id, date: r.date, shift: r.shift, workshop: r.workshop,
                itemCode: r.itemCode, itemName: r.itemName, domain: r.domain,
                action: 'Đồng ý sửa & Khóa lại', oldQty, newQty: r.qty, note: r.editReason + (note ? ' | ' + note : ''), by: u.email
              });
            } else {
              r.status = STATUS.LOCKED; r.resolvedBy = 'Từ chối bởi ' + u.name; r.updatedAt = now;
              store.logs.unshift({
                at: now, id: r.id, date: r.date, shift: r.shift, workshop: r.workshop,
                itemCode: r.itemCode, itemName: r.itemName, domain: r.domain,
                action: 'Từ chối yêu cầu sửa', oldQty, newQty: oldQty, note: note || 'Giữ nguyên số cũ', by: u.email
              });
            }
            count++;
          });
          saveStore();
          result = { ok: true, count };
        } else if (action === 'apiSaveUser') {
          const u = getUser(args[0]);
          if (u.role !== 'admin') throw new Error('Chỉ Admin mới được phân quyền.');
          const nu = args[1];
          const ex = store.users.find(x => x.email === nu.email.toLowerCase());
          if (ex) {
            ex.name = nu.name; ex.role = nu.role; ex.domain = nu.domain; ex.active = nu.active;
            if (nu.password) ex.password = nu.password;
          } else {
            store.users.push({ email: nu.email.toLowerCase(), password: nu.password, name: nu.name, role: nu.role, domain: nu.domain, active: nu.active });
          }
          saveStore();
          try { writeAccountsFile(store.users); } catch (e) {}
          result = { ok: true };
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ result }));
      } catch (err) {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404); res.end('Not Found');
});

server.listen(PORT, () => {
  console.log('Web App Đối chiếu Nguyên liệu đang chạy thử tại: http://localhost:' + PORT);
});
