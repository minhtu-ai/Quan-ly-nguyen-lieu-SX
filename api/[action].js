/**
 * Vercel Serverless Function: Cầu nối 2 chiều giữa Web App (vercel.app)
 * và Google Apps Script (lưu dữ liệu trực tiếp về Google Sheets).
 */
const APPS_SCRIPT_URL = (process.env.APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxcfkz3mMtm1BUkCS9x07SMOKiIeBgV1UrXFe75jn6ZPDQ-DjfgiuNEkyQbxO6LParLRg/exec').trim();
const APPS_SCRIPT_SECRET = (process.env.APPS_SCRIPT_SECRET || 'cfc-nvl-bridge-2026-secret').trim();

async function callAppsScript(action, args) {
  if (!APPS_SCRIPT_URL) {
    throw new Error('Web App chưa cấu hình biến môi trường APPS_SCRIPT_URL trên Vercel.');
  }
  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ secret: APPS_SCRIPT_SECRET, action, args }),
    redirect: 'follow'
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new Error('Phản hồi từ Google Apps Script không hợp lệ (HTTP ' + res.status + '). Hãy kiểm tra lại APPS_SCRIPT_URL và quyền triển khai "Anyone".');
  }
  if (json.error) throw new Error(json.error);
  return json.result;
}

async function readBody(req) {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body || '[]') : req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : [];
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const action = (req.query && req.query.action) || new URL(req.url, 'http://localhost').pathname.split('/').pop();

  try {
    const body = await readBody(req);
    const args = Array.isArray(body) ? body : [];
    const result = await callAppsScript(action, args);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ result }));
  } catch (err) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err && err.message ? err.message : String(err) }));
  }
};
