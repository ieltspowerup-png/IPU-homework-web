// Cổng HTTP. Thông báo lỗi trả cho người dùng bằng tiếng Việt.
import { promisify } from 'node:util';
import { gzip as gzipCallback } from 'node:zlib';
import { createAuth } from './auth.mjs';
import { changeVersion } from './changes.mjs';
import { createData, DataError } from './data.mjs';
import { asUser } from './db.mjs';
import { createFiles, FileError } from './files.mjs';
import { createFunctions } from './functions.mjs';
import { createStatic } from './static.mjs';

const gzip = promisify(gzipCallback);
const MAX_BODY = 64 * 1024;
const MAX_DATA_BODY = 10 * 1024 * 1024; // bài giảng dài, nhiều dòng; chỉ người đã đăng nhập
const MESSAGES = {
  too_many: [429, 'Thử đăng nhập quá nhiều lần. Vui lòng đợi 15 phút.'],
  invalid: [400, 'Thông tin đăng nhập chưa đúng.'],
  unauthorized: [401, 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.'],
  weak: [400, 'Mật khẩu cần từ 6 đến 72 ký tự.'],
};

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readJson(request, limit = MAX_BODY) {
  // Bắt buộc JSON: trang lạ không gửi được kiểu này mà không bị trình duyệt chặn (CORS).
  if (!String(request.headers['content-type'] || '').startsWith('application/json')) throw new RequestError(415, 'Yêu cầu không hợp lệ.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new RequestError(413, 'Yêu cầu quá lớn.');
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
// webDir: thư mục giao diện web để máy chủ phục vụ luôn; bỏ trống thì chỉ có API.
export function createApp({ db, authDb, filesDir, filesSecret, webDir, trustProxy = false, logger = console, fetchDocs }) {
  const auth = createAuth(authDb);
  const runData = createData();
  const web = webDir ? createStatic(webDir) : null;
  const files = filesDir ? createFiles({ db, authDb, directory: filesDir, secret: filesSecret }) : null;
  // Không gửi phiên thì là khách; gửi phiên sai hoặc hết hạn thì từ chối.
  const userOf = async request => {
    if (!request.headers.authorization) return null;
    const user = await auth.userFor(bearer(request));
    if (!user) throw new RequestError(401, MESSAGES.unauthorized[1]);
    return user.id;
  };
  const addressOf = request => {
    const forwarded = trustProxy ? String(request.headers['x-forwarded-for'] || '').split(',').pop().trim() : '';
    return forwarded || request.socket.remoteAddress || '';
  };
  const routes = {
    // Nơi đặt máy chủ thường hỏi "/" để biết máy còn sống.
    'GET /': async () => [200, { ok: true }],
    'GET /api/health': async () => { await db.query('select 1'); return [200, { ok: true }]; },
    // Cho web biết đang chạy với máy chủ này; url rỗng nghĩa là cùng địa chỉ.
    'GET /auth-config.json': async () => [200, { enabled: true, configured: true, authRequested: true, backend: 'ipu', url: '' }],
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
    // Web hỏi định kỳ thay cho realtime. Khách chưa đăng nhập không được nghe.
    'GET /api/changes': async request => {
      const user = await auth.userFor(bearer(request));
      if (!user) return failure('unauthorized');
      const version = await changeVersion(authDb, user.id);
      return version === null ? [403, { error: { message: 'Tài khoản chưa được cấp quyền.' } }] : [200, { version }];
    },
    // Một cửa cho đọc, ghi và gọi hàm. Không có mã phiên thì là khách (anon); mã sai thì từ chối.
    'POST /api/data': async request => {
      const userId = await userOf(request);
      const body = await readJson(request, userId ? MAX_DATA_BODY : MAX_BODY);
      // Web chỉ gọi hàm sau khi đăng nhập; vài hàm cũ bỏ qua kiểm quyền khi không có người dùng.
      if (!userId && body.op === 'rpc') throw new RequestError(401, MESSAGES.unauthorized[1]);
      return [200, { data: await asUser(db, userId, tx => runData(tx, body)) }];
    },
    'POST /api/auth/password': async request => {
      const { password } = await readJson(request);
      const result = await auth.changePassword(bearer(request), password);
      return result.error ? failure(result.error) : [200, { user: result.user }];
    },
  };
  for (const [key, run] of Object.entries(createFunctions({ db: authDb, auth, fetchDocs, logger }))) {
    const [method, name] = key.split(' ');
    routes[`${method} /functions/v1/${name}`] = async request => run({
      method, token: bearer(request), address: addressOf(request), body: method === 'POST' ? await readJson(request) : {},
    });
  }
  function failure(code) {
    const [status, message] = MESSAGES[code];
    return [status, { error: { code, message } }];
  }

  return async function handle(request, response) {
    let status = 500, body;
    try {
      const url = new URL(request.url || '/', 'http://localhost');
      const path = String(request.url || '').split('?')[0];
      // Dùng đường dẫn thô cho kho tệp: URL() tự gộp ".." trước khi kịp kiểm.
      if (files && path.startsWith('/storage/')) {
        const raw = { pathname: path, searchParams: url.searchParams };
        if (await files(request, response, { url: raw, userOf: () => userOf(request), readJson: () => readJson(request) })) return;
      }
      // Route của máy chủ được ưu tiên (trừ "/", là trang chủ khi có web), còn lại mới tìm trong tệp web.
      const key = `${request.method} ${path}`;
      const route = (!web || path !== '/') && Object.hasOwn(routes, key) ? routes[key] : null;
      if (!route && web && web(request, response, path, url.searchParams)) return;
      [status, body] = route ? await route(request) : [404, { error: { message: 'Không tìm thấy.' } }];
    } catch (error) {
      // Lỗi từ database hoặc yêu cầu dữ liệu: trả mã và lời như PostgREST để web xử lý như cũ.
      // Chỉ lỗi do chính yêu cầu mới trả nguyên văn; lỗi của máy chủ (mất database, sai mật khẩu kết nối...) thì ghi log.
      if (error instanceof DataError || (String(request.url).startsWith('/api/data') && /^(21|22|23|40|42|P0)[0-9A-Z]{3}$/.test(error.code || ''))) {
        status = error.code === '42501' ? 403 : error.code === '23505' ? 409 : 400;
        response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return response.end(JSON.stringify({ error: { message: error.message, code: error.code } }));
      }
      status = error instanceof RequestError || error instanceof FileError ? error.status : 500;
      if (response.headersSent) return response.destroy();
      // Không ghi thân yêu cầu hay header: có thể chứa mật khẩu, mã phiên.
      if (status === 500) logger.error('[IPU]', request.method, error.code || error.name, error.message);
      body = { error: { message: status === 500 ? 'Máy chủ gặp lỗi. Vui lòng thử lại.' : error.message } };
    }
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    let payload = JSON.stringify(body);
    // Nén dữ liệu lớn để đỡ tốn băng thông.
    if (payload.length > 1024 && /\bgzip\b/.test(request.headers['accept-encoding'] || '')) {
      payload = await gzip(payload);
      Object.assign(headers, { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
    }
    response.writeHead(status, headers);
    response.end(payload);
  };
}
