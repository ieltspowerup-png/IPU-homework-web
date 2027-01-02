// Cổng HTTP. Thông báo lỗi trả cho người dùng bằng tiếng Việt.
import { createAuth } from './auth.mjs';

const MAX_BODY = 64 * 1024;
const MESSAGES = {
  too_many: [429, 'Thử đăng nhập quá nhiều lần. Vui lòng đợi 15 phút.'],
  invalid: [400, 'Thông tin đăng nhập chưa đúng.'],
  unauthorized: [401, 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.'],
  weak: [400, 'Mật khẩu cần từ 8 đến 72 ký tự.'],
};

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readJson(request) {
  // Bắt buộc JSON: trang lạ không gửi được kiểu này mà không bị trình duyệt chặn (CORS).
  if (!String(request.headers['content-type'] || '').startsWith('application/json')) throw new RequestError(415, 'Yêu cầu không hợp lệ.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new RequestError(413, 'Yêu cầu quá lớn.');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new RequestError(400, 'Yêu cầu không hợp lệ.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, 'Yêu cầu không hợp lệ.');
  return body;
}

const bearer = request => /^Bearer ([A-Za-z0-9_-]{20,})$/.exec(request.headers.authorization || '')?.[1] || '';

// trustProxy: chỉ bật khi máy chủ nằm sau một reverse proxy (Vibe Host, Dokploy, nginx).
// Lấy địa chỉ CUỐI của X-Forwarded-For, là phần do proxy ghi; phần đầu do người gửi tự đặt được.
// db: kết nối authenticator (dữ liệu người dùng). authDb: kết nối ipu_auth (đăng nhập).
export function createApp({ db, authDb, trustProxy = false, logger = console }) {
  const auth = createAuth(authDb);
  const addressOf = request => {
    const forwarded = trustProxy ? String(request.headers['x-forwarded-for'] || '').split(',').pop().trim() : '';
    return forwarded || request.socket.remoteAddress || '';
  };
  const routes = {
    'GET /api/health': async () => { await db.query('select 1'); return [200, { ok: true }]; },
    'POST /api/auth/login': async request => {
      const { email, password, remember } = await readJson(request);
      const result = await auth.signIn({ email, password, remember: remember === true, address: addressOf(request) });
      return result.error ? failure(result.error) : [200, { access_token: result.token, expires_at: result.expiresAt, user: result.user }];
    },
    'GET /api/auth/user': async request => {
      const user = await auth.userFor(bearer(request));
      return user ? [200, { user }] : failure('unauthorized');
    },
    'POST /api/auth/logout': async request => { await auth.signOut(bearer(request)); return [200, { ok: true }]; },
    'POST /api/auth/password': async request => {
      const { password } = await readJson(request);
      const result = await auth.changePassword(bearer(request), password);
      return result.error ? failure(result.error) : [200, { user: result.user }];
    },
  };
  function failure(code) {
    const [status, message] = MESSAGES[code];
    return [status, { error: { code, message } }];
  }

  return async function handle(request, response) {
    let status = 500, body;
    try {
      const path = String(request.url || '').split('?')[0];
      const route = routes[`${request.method} ${path}`];
      [status, body] = route ? await route(request) : [404, { error: { message: 'Không tìm thấy.' } }];
    } catch (error) {
      status = error instanceof RequestError ? error.status : 500;
      // Không ghi thân yêu cầu hay header: có thể chứa mật khẩu, mã phiên.
      if (status === 500) logger.error('[IPU]', request.method, error.code || error.name, error.message);
      body = { error: { message: status === 500 ? 'Máy chủ gặp lỗi. Vui lòng thử lại.' : error.message } };
    }
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    response.end(JSON.stringify(body));
  };
}
