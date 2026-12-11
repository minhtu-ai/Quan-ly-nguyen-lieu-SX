/**
 * ============================================================================
 *  ỨNG DỤNG ĐỐI CHIẾU GIAO NHẬN NGUYÊN LIỆU – XÍ NGHIỆP & KHO
 *  Google Apps Script Backend (Web App)
 * ----------------------------------------------------------------------------
 *  - Lưu toàn bộ dữ liệu trực tiếp về Google Sheets:
 *      + DANH_MUC_NVL : Danh mục mã hàng hoá MISA & mảng phụ trách
 *      + GIAO_NHAN_CA : Nhật ký giao nhận theo Ca 1/Ca 2 & Xưởng F1/F3/F4/F5
 *      + TONG_HOP_NGAY: Tự động tổng hợp theo ngày cho F1, F3, F4, F5 & Cả XN
 *      + LICH_SU_SUA  : Nhật ký kiểm toán (Audit log) mọi thao tác khóa/sửa
 *      + USERS        : Phân quyền tài khoản (Admin / Xí nghiệp / 4 Thủ kho)
 *  - Cơ chế khóa & mở khóa đồng thuận 2 chiều:
 *      Chờ xác nhận -> (Kho đúng mảng Xác nhận) -> Đã khóa
 *      Đã khóa -> (XN hoặc Kho gửi Đề xuất sửa + Lý do) -> Chờ bên kia đồng ý
 *      -> (Bên còn lại Đồng ý) -> Cập nhật số mới & TỰ ĐỘNG KHÓA LẠI NGAY
 * ============================================================================
 */

const CONFIG = {
  APP_TITLE: 'Đối chiếu Giao nhận Nguyên liệu – Xí nghiệp & Kho',
  SPREADSHEET_ID: '1k6V-2C6FcHcnNuGTVHCVVisfE8lnsk65zWBn9lw4rRs',
  CATALOG_SHEET_ID: '16ZokxgbCtZwTT3HadzOFTlyH_ecuPAFGzJLC_rejBDc',

  TAB_DANH_MUC: 'DANH_MUC_NVL',
  TAB_GIAO_NHAN: 'GIAO_NHAN_CA',
  TAB_TONG_HOP: 'TONG_HOP_NGAY',
  TAB_LICH_SU: 'LICH_SU_SUA',
  TAB_USERS: 'USERS',

  WORKSHOPS: ['F1', 'F3', 'F4', 'F5'],
  SHIFTS: ['Ca 1', 'Ca 2'],
  DOMAINS: ['Nguyên liệu', 'Phụ gia', 'Sản phẩm', 'Bao bì'],

  SESSION_HOURS: 8,
  MAX_LOGIN_FAILS: 5,
  LOCK_MINUTES: 15,
  DEFAULT_API_SECRET: 'cfc-nvl-bridge-2026-secret'
};

const STATUS = {
  PENDING: 'Chờ xác nhận',
  LOCKED: 'Đã khóa',
  REQ_EDIT_XN: 'Chờ Kho đồng ý sửa',
  REQ_EDIT_KHO: 'Chờ XN đồng ý sửa'
};

/* ------------------------------------------------------------------------ */
/*  WEB APP ENTRY & JSON API BRIDGE (cho Vercel / Web App tên miền riêng)   */
/* ------------------------------------------------------------------------ */
function doGet() {
  try {
    return HtmlService.createTemplateFromFile('Index').evaluate()
      .setTitle(CONFIG.APP_TITLE)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  } catch (e) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      service: CONFIG.APP_TITLE,
      mode: 'api-bridge'
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const expectedSecret = PropertiesService.getScriptProperties().getProperty('API_SECRET') || CONFIG.DEFAULT_API_SECRET;
    if (body.secret !== expectedSecret) throw new Error('Sai mã bảo mật API_SECRET.');

    const handlers = {
      apiLogin: apiLogin,
      apiLogout: apiLogout,
      apiMe: apiMe,
      apiChangePassword: apiChangePassword,
      apiGetData: apiGetData,
      apiAddEntries: apiAddEntries,
      apiEditPending: apiEditPending,
      apiDeletePending: apiDeletePending,
      apiConfirmEntries: apiConfirmEntries,
      apiRequestEdit: apiRequestEdit,
      apiResolveEdit: apiResolveEdit,
      apiSaveUser: apiSaveUser,
      apiProtectSheets: apiProtectSheets
    };
    const fn = handlers[body.action];
    if (!fn) throw new Error('Không hỗ trợ API: ' + body.action);
    const args = Array.isArray(body.args) ? body.args : [];
    const result = fn.apply(null, args);
    return ContentService.createTextOutput(JSON.stringify({ result: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ error: err && err.message ? err.message : String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ------------------------------------------------------------------------ */
/*  KHỞI TẠO / KIỂM TRA CẤU TRÚC SHEET (Chạy 1 lần khi cài đặt)             */
/* ------------------------------------------------------------------------ */
function setupApp() {
  const ss = getSS_();
  ensureSheet_(ss, CONFIG.TAB_DANH_MUC, ['NHÓM NVL', 'MÃ NGUYÊN LIỆU', 'TÊN NGUYÊN LIỆU', 'MẢNG PHỤ TRÁCH', 'TÊN CHUẨN MISA', 'ĐVT', 'GHI CHÚ ĐỐI CHIẾU']);
  ensureSheet_(ss, CONFIG.TAB_GIAO_NHAN, [
    'ID', 'Ngày', 'Ca', 'Xưởng', 'Mã NVL', 'Tên NVL', 'Mảng phụ trách', 'ĐVT',
    'Số lượng', 'Loại GD', 'Ghi chú', 'Người nhập', 'Thời gian nhập',
    'Trạng thái', 'Người xác nhận', 'Thời gian khóa',
    'Yêu cầu sửa bởi', 'Lý do sửa', 'Số lượng đề xuất', 'Người đồng ý mở', 'Cập nhật cuối'
  ]);
  ensureSheet_(ss, CONFIG.TAB_TONG_HOP, [
    'Ngày', 'Mã NVL', 'Tên NVL', 'Mảng phụ trách', 'ĐVT',
    'F1 (Ca 1)', 'F1 (Ca 2)', 'Tổng F1',
    'F3 (Ca 1)', 'F3 (Ca 2)', 'Tổng F3',
    'F4 (Ca 1)', 'F4 (Ca 2)', 'Tổng F4',
    'F5 (Ca 1)', 'F5 (Ca 2)', 'Tổng F5',
    'TỔNG CẢ XÍ NGHIỆP', 'Trạng thái đối chiếu'
  ]);
  ensureSheet_(ss, CONFIG.TAB_LICH_SU, [
    'Thời điểm', 'ID Giao dịch', 'Ngày', 'Ca', 'Xưởng', 'Mã NVL', 'Tên NVL', 'Mảng',
    'Hành động', 'Số lượng cũ', 'Số lượng mới', 'Lý do / Ghi chú', 'Người thực hiện'
  ]);
  ensureSheet_(ss, CONFIG.TAB_USERS, [
    'Email', 'Mật khẩu', 'Họ tên', 'Bộ phận (admin/xi_nghiep/kho)', 'Mảng phụ trách (Tất cả/Nguyên liệu/Phụ gia/Sản phẩm/Bao bì)', 'Kích hoạt (TRUE/FALSE)'
  ]);
  protectAllSheets_(ss);
  Logger.log('Đã kiểm tra, khởi tạo và khóa bảo vệ tất cả các tab: ' + ss.getUrl());
  return ss.getUrl();
}

/**
 * Khóa bảo vệ tất cả các tab dữ liệu trên Google Sheets: chỉ chủ sở hữu (Admin) & Web App được ghi.
 */
function protectAllSheets_(ss) {
  const tabs = [CONFIG.TAB_DANH_MUC, CONFIG.TAB_GIAO_NHAN, CONFIG.TAB_TONG_HOP, CONFIG.TAB_LICH_SU, CONFIG.TAB_USERS];
  tabs.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    try {
      const existing = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
      let prot = existing && existing.length ? existing[0] : sh.protect();
      prot.setDescription('Khóa bảo vệ dữ liệu Web App (chỉ Admin/App được ghi)');
      prot.setWarningOnly(false);
      const editors = prot.getEditors();
      if (editors && editors.length) prot.removeEditors(editors);
      if (prot.canDomainEdit()) prot.setDomainEdit(false);
    } catch (e) {}
  });
}

function apiProtectSheets(token) {
  const me = requireUser_(token);
  if (me.role !== 'admin') throw new Error('Chỉ Quản trị viên mới được chạy khóa bảo vệ Google Sheets.');
  protectAllSheets_(getSS_());
  return { ok: true };
}

/* ------------------------------------------------------------------------ */
/*  AUTHENTICATION API                                                       */
/* ------------------------------------------------------------------------ */
function apiLogin(email, password) {
  email = String(email || '').trim().toLowerCase();
  password = String(password || '');
  if (!email || !password) throw new Error('Vui lòng nhập email và mật khẩu.');

  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + email;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= CONFIG.MAX_LOGIN_FAILS) {
    throw new Error('Tài khoản tạm khóa ' + CONFIG.LOCK_MINUTES + ' phút do nhập sai nhiều lần.');
  }

  const sh = getSS_().getSheetByName(CONFIG.TAB_USERS);
  const values = sh.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (String(row[0]).trim().toLowerCase() !== email) continue;
    const active = String(row[5]).toUpperCase() !== 'FALSE' && row[5] !== false;
    if (!active) throw new Error('Tài khoản đã bị vô hiệu hóa.');
    if (!checkPassword_(password, String(row[1]))) break;

    // Tự động mã hóa mật khẩu sau lần đăng nhập thành công đầu tiên
    if (String(row[1]).indexOf('sha256:') !== 0) {
      sh.getRange(r + 1, 2).setValue(hashPassword_(password));
    }
    cache.remove(failKey);
    const user = {
      email: email,
      name: String(row[2] || email),
      role: normRole_(row[3]),
      domain: String(row[4] || 'Tất cả').trim()
    };
    const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
    cache.put('sess_' + token, JSON.stringify(user), CONFIG.SESSION_HOURS * 3600);
    return { token: token, user: user };
  }

  cache.put(failKey, String(fails + 1), CONFIG.LOCK_MINUTES * 60);
  throw new Error('Email không có quyền truy cập hoặc mật khẩu không đúng.');
}

function apiLogout(token) {
  if (token) CacheService.getScriptCache().remove('sess_' + token);
  return true;
}

function apiMe(token) {
  return requireUser_(token);
}

function apiChangePassword(token, oldPw, newPw) {
  const user = requireUser_(token);
  if (!newPw || String(newPw).length < 6) throw new Error('Mật khẩu mới phải từ 6 ký tự trở lên.');
  const sh = getSS_().getSheetByName(CONFIG.TAB_USERS);
  const values = sh.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][0]).trim().toLowerCase() === user.email) {
      if (!checkPassword_(String(oldPw || ''), String(values[r][1]))) {
        throw new Error('Mật khẩu hiện tại không đúng.');
      }
      sh.getRange(r + 1, 2).setValue(hashPassword_(String(newPw)));
      return true;
    }
  }
  throw new Error('Không tìm thấy tài khoản.');
}

/* ------------------------------------------------------------------------ */
/*  DATA API                                                                 */
/* ------------------------------------------------------------------------ */
function apiGetData(token) {
  const user = requireUser_(token);
  const ss = getSS_();

  let catalog = readCatalog_(ss);
  let records = readRecords_(ss);
  let logs = readLogs_(ss);
  const users = (user.role === 'admin') ? readUsersSafe_(ss) : [];

  // Phân quyền xem chặt cho Thủ kho: chỉ trả về dữ liệu thuộc mảng phụ trách của thủ kho đó
  if (user.role === 'kho' && user.domain && user.domain !== 'Tất cả') {
    catalog = catalog.filter(c => canManageDomain_(user, c.domain));
    records = records.filter(r => canManageDomain_(user, r.domain));
    logs = logs.filter(l => canManageDomain_(user, l.domain));
  }

  // Bảo mật: CHỈ Admin mới nhận được link mở trực tiếp Google Sheets
  const links = (user.role === 'admin') ? {
    mainSheet: ss.getUrl(),
    catalogSheet: 'https://docs.google.com/spreadsheets/d/' + CONFIG.CATALOG_SHEET_ID + '/edit'
  } : {};

  return {
    user: user,
    catalog: catalog,
    records: records,
    logs: logs,
    users: users,
    links: links
  };
}

/**
 * Xí nghiệp thêm 1 hoặc nhiều dòng giao nhận cho 1 ca/xưởng
 */
function apiAddEntries(token, entries) {
  const user = requireUser_(token);
  if (user.role !== 'xi_nghiep' && user.role !== 'admin') {
    throw new Error('Chỉ tài khoản Xí nghiệp mới có quyền nhập số liệu giao nhận.');
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('Chưa có dòng dữ liệu nào để lưu.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSS_();
    const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
    const catalog = readCatalog_(ss);
    const nowStr = formatNow_();
    const newRows = [];
    const logRows = [];

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const dateStr = String(e.date || '').trim();
      const shift = String(e.shift || '').trim();
      const workshop = String(e.workshop || '').trim();
      const itemName = String(e.itemName || '').trim();
      const txType = String(e.txType || 'Nhận').trim();
      let qty = Number(e.qty);

      if (!dateStr || !CONFIG.SHIFTS.includes(shift) || !CONFIG.WORKSHOPS.includes(workshop)) {
        throw new Error('Dòng ' + (i + 1) + ': Thiếu hoặc sai Ngày / Ca / Xưởng.');
      }
      if (!itemName) throw new Error('Dòng ' + (i + 1) + ': Chưa chọn nguyên liệu.');
      if (isNaN(qty) || qty === 0) throw new Error('Dòng ' + (i + 1) + ': Số lượng phải khác 0.');

      // Nếu chọn loại "Trả kho" mà người dùng nhập số dương -> tự động đổi thành số âm
      if (txType === 'Trả kho' && qty > 0) qty = -qty;

      // Tìm thông tin chuẩn từ danh mục
      const cat = catalog.find(c => c.name === itemName || (e.itemCode && c.code === e.itemCode));
      const itemCode = cat ? cat.code : String(e.itemCode || '').trim();
      const domain = cat ? cat.domain : String(e.domain || 'Nguyên liệu').trim();
      const unit = cat ? cat.unit : String(e.unit || 'Tấn').trim();
      const note = String(e.note || '').trim();

      const id = 'GN' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMddHHmmss') + '-' + Math.floor(100 + Math.random() * 900);

      newRows.push([
        id, "'" + dateStr, shift, workshop, itemCode ? ("'" + itemCode) : '',
        itemName, domain, unit, qty, txType, note,
        user.name + ' (' + user.email + ')', nowStr,
        STATUS.PENDING, '', '', '', '', '', '', nowStr
      ]);

      logRows.push([
        nowStr, id, "'" + dateStr, shift, workshop, itemCode ? ("'" + itemCode) : '',
        itemName, domain, 'Nhập mới', '', qty, txType + (note ? ' - ' + note : ''), user.email
      ]);
    }

    if (newRows.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, newRows.length, newRows[0].length).setValues(newRows);
      appendLogs_(ss, logRows);
      rebuildSummarySheet_(ss);
    }
    return { ok: true, added: newRows.length };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xí nghiệp sửa dòng đang ở trạng thái "Chờ xác nhận" (chưa bị khóa)
 */
function apiEditPending(token, id, payload) {
  const user = requireUser_(token);
  if (user.role !== 'xi_nghiep' && user.role !== 'admin') {
    throw new Error('Chỉ tài khoản Xí nghiệp mới được sửa dòng chưa xác nhận.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSS_();
    const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
    const found = findRowById_(sh, id);
    if (!found) throw new Error('Không tìm thấy giao dịch ' + id);
    const row = found.values;
    if (String(row[13]) !== STATUS.PENDING) {
      throw new Error('Dữ liệu đã được khóa hoặc đang chờ duyệt sửa. Không thể tự ý chỉnh sửa!');
    }

    let qty = Number(payload.qty);
    const txType = String(payload.txType || row[9]).trim();
    if (isNaN(qty) || qty === 0) throw new Error('Số lượng không hợp lệ.');
    if (txType === 'Trả kho' && qty > 0) qty = -qty;

    const dateStr = String(payload.date || row[1]).trim();
    const shift = String(payload.shift || row[2]).trim();
    const workshop = String(payload.workshop || row[3]).trim();
    const itemName = String(payload.itemName || row[5]).trim();
    const note = payload.note !== undefined ? String(payload.note).trim() : String(row[10] || '');

    if (!dateStr || !CONFIG.SHIFTS.includes(shift) || !CONFIG.WORKSHOPS.includes(workshop)) {
      throw new Error('Ngày / Ca / Xưởng không hợp lệ.');
    }
    if (!itemName) throw new Error('Chưa chọn nguyên liệu.');

    const catalog = readCatalog_(ss);
    const cat = catalog.find(c => c.name === itemName);
    const itemCode = cat ? cat.code : String(payload.itemCode !== undefined ? payload.itemCode : row[4]).trim();
    const domain = cat ? cat.domain : String(payload.domain || row[6] || 'Nguyên liệu').trim();
    const unit = cat ? cat.unit : String(payload.unit || row[7] || 'Tấn').trim();

    const oldQty = row[8];
    const nowStr = formatNow_();
    sh.getRange(found.rowIndex, 2, 1, 10).setValues([[
      "'" + dateStr, shift, workshop, itemCode ? ("'" + itemCode) : '',
      itemName, domain, unit, qty, txType, note
    ]]);
    sh.getRange(found.rowIndex, 21).setValue(nowStr);

    appendLogs_(ss, [[
      nowStr, id, "'" + dateStr, shift, workshop, itemCode ? ("'" + itemCode) : '',
      itemName, domain, 'Sửa trước khi khóa', oldQty, qty, note, user.email
    ]]);
    rebuildSummarySheet_(ss);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xí nghiệp xóa dòng đang "Chờ xác nhận" (tuyệt đối không xóa được dòng đã khóa)
 */
function apiDeletePending(token, id) {
  const user = requireUser_(token);
  if (user.role !== 'xi_nghiep' && user.role !== 'admin') {
    throw new Error('Chỉ tài khoản Xí nghiệp mới được xóa dòng chưa xác nhận.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSS_();
    const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
    const found = findRowById_(sh, id);
    if (!found) throw new Error('Không tìm thấy giao dịch ' + id);
    const row = found.values;
    if (String(row[13]) !== STATUS.PENDING) {
      throw new Error('Dữ liệu đã khóa, không thể xóa!');
    }
    const nowStr = formatNow_();
    sh.deleteRow(found.rowIndex);
    appendLogs_(ss, [[
      nowStr, id, "'" + row[1], row[2], row[3], row[4] ? ("'" + row[4]) : '',
      row[5], row[6], 'Xóa trước khi khóa', row[8], 0, 'Xóa dòng chờ xác nhận', user.email
    ]]);
    rebuildSummarySheet_(ss);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Thủ kho xác nhận & KHÓA 1 hoặc nhiều dòng (chỉ xác nhận đúng mảng phụ trách)
 */
function apiConfirmEntries(token, ids) {
  const user = requireUser_(token);
  if (user.role !== 'kho' && user.role !== 'admin') {
    throw new Error('Chỉ Bộ phận Kho mới có quyền Xác nhận & Khóa số liệu.');
  }
  if (!Array.isArray(ids) || ids.length === 0) throw new Error('Chưa chọn dòng nào để xác nhận.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSS_();
    const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
    const data = sh.getDataRange().getValues();
    const nowStr = formatNow_();
    const idSet = {};
    ids.forEach(x => idSet[String(x)] = true);

    let confirmedCount = 0;
    const logRows = [];

    for (let r = 1; r < data.length; r++) {
      const row = data[r];
      const id = String(row[0]);
      if (!idSet[id]) continue;
      if (String(row[13]) !== STATUS.PENDING) continue;

      const domain = String(row[6] || '').trim();
      if (user.role === 'kho' && !canManageDomain_(user, domain)) {
        throw new Error('Bạn phụ trách mảng "' + user.domain + '", không thể xác nhận mặt hàng mảng "' + domain + '" (' + row[5] + ').');
      }

      sh.getRange(r + 1, 14, 1, 3).setValues([[STATUS.LOCKED, user.name + ' (' + user.email + ')', nowStr]]);
      sh.getRange(r + 1, 21).setValue(nowStr);
      confirmedCount++;

      logRows.push([
        nowStr, id, "'" + row[1], row[2], row[3], row[4] ? ("'" + row[4]) : '',
        row[5], domain, 'Kho xác nhận & Khóa', row[8], row[8], 'Đã đối chiếu khớp', user.email
      ]);
    }

    if (confirmedCount === 0) throw new Error('Không có dòng hợp lệ nào ở trạng thái Chờ xác nhận.');
    appendLogs_(ss, logRows);
    rebuildSummarySheet_(ss);
    return { ok: true, count: confirmedCount };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đề xuất chỉnh sửa dòng ĐÃ KHÓA (cần bên còn lại đồng ý)
 */
function apiRequestEdit(token, id, proposedQty, reason) {
  const user = requireUser_(token);
  if (user.role !== 'xi_nghiep' && user.role !== 'kho' && user.role !== 'admin') {
    throw new Error('Không có quyền gửi yêu cầu chỉnh sửa.');
  }
  const qty = Number(proposedQty);
  reason = String(reason || '').trim();
  if (isNaN(qty)) throw new Error('Số lượng đề xuất không hợp lệ.');
  if (!reason) throw new Error('Vui lòng nhập lý do đề xuất chỉnh sửa.');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSS_();
    const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
    const found = findRowById_(sh, id);
    if (!found) throw new Error('Không tìm thấy giao dịch ' + id);
    const row = found.values;

    if (String(row[13]) !== STATUS.LOCKED) {
      throw new Error('Chỉ gửi đề xuất sửa cho các dòng đang ở trạng thái Đã khóa.');
    }
    const domain = String(row[6] || '').trim();
    if (user.role === 'kho' && !canManageDomain_(user, domain)) {
      throw new Error('Bạn phụ trách mảng "' + user.domain + '", không thể yêu cầu sửa mặt hàng mảng "' + domain + '".');
    }

    const nextStatus = (user.role === 'kho') ? STATUS.REQ_EDIT_KHO : STATUS.REQ_EDIT_XN;
    const nowStr = formatNow_();

    sh.getRange(found.rowIndex, 14).setValue(nextStatus);
    sh.getRange(found.rowIndex, 17, 1, 5).setValues([[
      user.name + ' (' + user.email + ')', reason, qty, '', nowStr
    ]]);

    appendLogs_(ss, [[
      nowStr, id, "'" + row[1], row[2], row[3], row[4] ? ("'" + row[4]) : '',
      row[5], domain, 'Đề xuất mở khóa sửa', row[8], qty, reason, user.email
    ]]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Bên còn lại Đồng ý (hoặc Từ chối) yêu cầu sửa -> nếu Đồng ý sẽ cập nhật số mới & TỰ KHÓA LẠI NGAY
 */
function apiResolveEdit(token, id, approve, resolveNote) {
  const user = requireUser_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSS_();
    const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
    const found = findRowById_(sh, id);
    if (!found) throw new Error('Không tìm thấy giao dịch ' + id);
    const row = found.values;
    const st = String(row[13]);
    const domain = String(row[6] || '').trim();

    if (st === STATUS.REQ_EDIT_XN) {
      // Xí nghiệp đề xuất -> phải là Kho đúng mảng (hoặc Admin) duyệt
      if (user.role !== 'kho' && user.role !== 'admin') {
        throw new Error('Yêu cầu này do Xí nghiệp tạo, cần Thủ kho phụ trách mảng "' + domain + '" đồng ý.');
      }
      if (user.role === 'kho' && !canManageDomain_(user, domain)) {
        throw new Error('Bạn không phụ trách mảng "' + domain + '".');
      }
    } else if (st === STATUS.REQ_EDIT_KHO) {
      // Kho đề xuất -> phải là Xí nghiệp (hoặc Admin) duyệt
      if (user.role !== 'xi_nghiep' && user.role !== 'admin') {
        throw new Error('Yêu cầu này do Bộ phận Kho tạo, cần tài khoản Xí nghiệp đồng ý.');
      }
    } else {
      throw new Error('Giao dịch không ở trạng thái chờ đồng ý sửa.');
    }

    const oldQty = Number(row[8]);
    const newQty = Number(row[18]);
    const reqReason = String(row[17] || '');
    const nowStr = formatNow_();
    const noteText = String(resolveNote || '').trim();

    if (approve) {
      // Cập nhật số lượng mới & TỰ ĐỘNG KHÓA LẠI NGAY
      sh.getRange(found.rowIndex, 9).setValue(newQty);
      sh.getRange(found.rowIndex, 14).setValue(STATUS.LOCKED);
      sh.getRange(found.rowIndex, 16).setValue(nowStr);
      sh.getRange(found.rowIndex, 20, 1, 2).setValues([[user.name + ' (' + user.email + ')', nowStr]]);

      appendLogs_(ss, [[
        nowStr, id, "'" + row[1], row[2], row[3], row[4] ? ("'" + row[4]) : '',
        row[5], domain, 'Đồng ý sửa & Khóa lại', oldQty, newQty,
        'Lý do: ' + reqReason + (noteText ? ' | Phản hồi: ' + noteText : ''), user.email
      ]]);
      rebuildSummarySheet_(ss);
    } else {
      // Từ chối -> giữ nguyên số cũ & quay lại trạng thái Đã khóa
      sh.getRange(found.rowIndex, 14).setValue(STATUS.LOCKED);
      sh.getRange(found.rowIndex, 20, 1, 2).setValues([['Từ chối bởi ' + user.name, nowStr]]);

      appendLogs_(ss, [[
        nowStr, id, "'" + row[1], row[2], row[3], row[4] ? ("'" + row[4]) : '',
        row[5], domain, 'Từ chối yêu cầu sửa', oldQty, oldQty,
        'Từ chối đề xuất (' + newQty + ')' + (noteText ? ': ' + noteText : ''), user.email
      ]]);
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Admin cập nhật hoặc thêm tài khoản người dùng
 */
function apiSaveUser(token, userObj) {
  const me = requireUser_(token);
  if (me.role !== 'admin') throw new Error('Chỉ Quản trị viên mới có quyền phân quyền tài khoản.');
  const email = String(userObj.email || '').trim().toLowerCase();
  const name = String(userObj.name || '').trim();
  const role = normRole_(userObj.role);
  const domain = (role === 'kho') ? String(userObj.domain || 'Nguyên liệu').trim() : 'Tất cả';
  const active = userObj.active !== false;
  const password = String(userObj.password || '').trim();
  if (!email || !name) throw new Error('Vui lòng nhập Email và Họ tên.');

  const sh = getSS_().getSheetByName(CONFIG.TAB_USERS);
  const data = sh.getDataRange().getValues();
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][0]).trim().toLowerCase() === email) {
      const pwVal = password ? hashPassword_(password) : data[r][1];
      sh.getRange(r + 1, 1, 1, 6).setValues([[email, pwVal, name, role, domain, active]]);
      return { ok: true, updated: true };
    }
  }
  if (!password) throw new Error('Vui lòng nhập mật khẩu cho tài khoản mới.');
  sh.appendRow([email, hashPassword_(password), name, role, domain, active]);
  return { ok: true, created: true };
}

/* ------------------------------------------------------------------------ */
/*  TỰ ĐỘNG TỔNG HỢP LÊN TAB TONG_HOP_NGAY                                   */
/* ------------------------------------------------------------------------ */
function rebuildSummarySheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.TAB_TONG_HOP);
  if (!sh) return;
  const records = readRecords_(ss);

  // Gom nhóm theo Ngày + Tên NVL
  const map = {};
  records.forEach(r => {
    const key = r.date + '||' + r.itemName;
    if (!map[key]) {
      map[key] = {
        date: r.date, code: r.itemCode, name: r.itemName, domain: r.domain, unit: r.unit,
        F1_1: 0, F1_2: 0, F3_1: 0, F3_2: 0, F4_1: 0, F4_2: 0, F5_1: 0, F5_2: 0,
        allLocked: true
      };
    }
    const g = map[key];
    const caIdx = (r.shift === 'Ca 2') ? '2' : '1';
    const fKey = r.workshop + '_' + caIdx;
    if (g.hasOwnProperty(fKey)) g[fKey] = round3_(g[fKey] + r.qty);
    if (r.status !== STATUS.LOCKED) g.allLocked = false;
  });

  const keys = Object.keys(map).sort((a, b) => b.localeCompare(a));
  const rows = keys.map(k => {
    const g = map[k];
    const tF1 = round3_(g.F1_1 + g.F1_2);
    const tF3 = round3_(g.F3_1 + g.F3_2);
    const tF4 = round3_(g.F4_1 + g.F4_2);
    const tF5 = round3_(g.F5_1 + g.F5_2);
    const total = round3_(tF1 + tF3 + tF4 + tF5);
    return [
      "'" + g.date, g.code ? ("'" + g.code) : '', g.name, g.domain, g.unit,
      g.F1_1, g.F1_2, tF1,
      g.F3_1, g.F3_2, tF3,
      g.F4_1, g.F4_2, tF4,
      g.F5_1, g.F5_2, tF5,
      total, g.allLocked ? 'Đã khóa đủ' : 'Còn chờ xác nhận'
    ];
  });

  const lastRow = sh.getLastRow();
  if (lastRow > 1) sh.getRange(2, 1, lastRow - 1, 19).clearContent();
  if (rows.length > 0) sh.getRange(2, 1, rows.length, 19).setValues(rows);
}

/* ------------------------------------------------------------------------ */
/*  HELPERS                                                                  */
/* ------------------------------------------------------------------------ */
function getSS_() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  // Tự động đảm bảo Google Sheets dùng locale vi_VN để số thập phân hiển thị dấu "," (VD: 2,5)
  try {
    if (ss.getSpreadsheetLocale() !== 'vi_VN') ss.setSpreadsheetLocale('vi_VN');
  } catch (e) {}
  return ss;
}

function ensureSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#1e3a5f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readCatalog_(ss) {
  const sh = ss.getSheetByName(CONFIG.TAB_DANH_MUC);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 7).getDisplayValues();
  return vals.filter(r => r[2]).map(r => ({
    group: r[0],
    code: r[1],
    name: r[2],
    domain: r[3] || 'Nguyên liệu',
    misaName: r[4],
    unit: r[5] || 'Tấn',
    note: r[6]
  }));
}

function readRecords_(ss) {
  const sh = ss.getSheetByName(CONFIG.TAB_GIAO_NHAN);
  if (!sh || sh.getLastRow() < 2) return [];
  const numRows = sh.getLastRow() - 1;
  const rng = sh.getRange(2, 1, numRows, 21);
  const vals = rng.getDisplayValues();
  const rawVals = rng.getValues();
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    if (!r[0]) continue;
    const raw = rawVals[i];
    const numQty = (typeof raw[8] === 'number') ? raw[8] : parseViOrEnNumber_(r[8]);
    const propVal = raw[18] !== '' && raw[18] !== null && raw[18] !== undefined
      ? ((typeof raw[18] === 'number') ? raw[18] : parseViOrEnNumber_(r[18]))
      : null;
    out.push({
      id: r[0],
      date: r[1],
      shift: r[2],
      workshop: r[3],
      itemCode: r[4],
      itemName: r[5],
      domain: r[6],
      unit: r[7],
      qty: numQty || 0,
      txType: r[9],
      note: r[10],
      createdBy: r[11],
      createdAt: r[12],
      status: r[13],
      confirmedBy: r[14],
      lockedAt: r[15],
      editReqBy: r[16],
      editReason: r[17],
      proposedQty: propVal,
      resolvedBy: r[19],
      updatedAt: r[20]
    });
  }
  return out.reverse();
}

function parseViOrEnNumber_(v) {
  if (typeof v === 'number') return v;
  let s = String(v || '').trim();
  if (!s) return 0;
  // Nếu dạng Việt Nam (có dấu phẩy thập phân, VD 1.250,5 hoặc 18,5)
  if (s.includes(',') && (!s.includes('.') || s.lastIndexOf(',') > s.lastIndexOf('.'))) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

function readLogs_(ss) {
  const sh = ss.getSheetByName(CONFIG.TAB_LICH_SU);
  if (!sh || sh.getLastRow() < 2) return [];
  const last = sh.getLastRow();
  const start = Math.max(2, last - 299);
  const vals = sh.getRange(start, 1, last - start + 1, 13).getDisplayValues();
  return vals.map(r => ({
    at: r[0], id: r[1], date: r[2], shift: r[3], workshop: r[4],
    itemCode: r[5], itemName: r[6], domain: r[7], action: r[8],
    oldQty: r[9], newQty: r[10], note: r[11], by: r[12]
  })).reverse();
}

function readUsersSafe_(ss) {
  const sh = ss.getSheetByName(CONFIG.TAB_USERS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues().filter(r => r[0]).map(r => ({
    email: r[0], name: r[2], role: normRole_(r[3]), domain: r[4] || 'Tất cả',
    active: String(r[5]).toUpperCase() !== 'FALSE'
  }));
}

function appendLogs_(ss, rows) {
  if (!rows || !rows.length) return;
  const sh = ss.getSheetByName(CONFIG.TAB_LICH_SU);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function findRowById_(sh, id) {
  const vals = sh.getDataRange().getValues();
  for (let r = 1; r < vals.length; r++) {
    if (String(vals[r][0]) === String(id)) return { rowIndex: r + 1, values: vals[r] };
  }
  return null;
}

function requireUser_(token) {
  if (!token) throw new Error('SESSION_EXPIRED');
  const raw = CacheService.getScriptCache().get('sess_' + token);
  if (!raw) throw new Error('SESSION_EXPIRED');
  return JSON.parse(raw);
}

function normRole_(r) {
  const s = String(r || '').trim().toLowerCase();
  if (s === 'admin') return 'admin';
  if (s === 'xi_nghiep' || s === 'xn' || s === 'xí nghiệp') return 'xi_nghiep';
  if (s === 'kho' || s === 'thu_kho' || s === 'thủ kho') return 'kho';
  return 'viewer';
}

function canManageDomain_(user, itemDomain) {
  if (user.role === 'admin') return true;
  if (!user.domain || user.domain === 'Tất cả') return true;
  const list = user.domain.split(',').map(x => x.trim().toLowerCase());
  return list.includes(String(itemDomain || '').trim().toLowerCase());
}

function hashPassword_(pw) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pw, Utilities.Charset.UTF_8);
  return 'sha256:' + bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function checkPassword_(plain, stored) {
  if (!stored) return false;
  if (stored.indexOf('sha256:') === 0) return hashPassword_(plain) === stored;
  return plain === stored;
}

function formatNow_() {
  return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
}

function round3_(n) {
  return Math.round((Number(n) || 0) * 1000) / 1000;
}
