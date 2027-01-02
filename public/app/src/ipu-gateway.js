/*
 * Cửa dữ liệu cho MÁY CHỦ RIÊNG (server/), dùng khi auth-config.json có "backend": "ipu". Không tải thư viện Supabase.
 * Cùng tên cửa và dạng trả về { data, error } như createDataGateway trong data-gateway.js. Thêm hai thứ chỉ bản này có:
 *   versionedChanges   web không cần tự tải lại định kỳ
 *   syncChanges()      gọi TRƯỚC khi đọc dữ liệu; gọi hàm trả về SAU KHI đọc xong để ghi nhớ đã có bản mới nhất
 */
import { createAuthStorage, createSignedUrlMap, readRowsIncrementally } from './data-gateway.js?v=2';

const SESSION_KEY = 'ipu-server-session';
const MAX_REPEAT_GAP = 32; // số lần hỏi giữa hai lần báo lại, khi đọc lại cứ hỏng

// Điều kiện undefined sẽ rơi mất khi đổi sang JSON, thành đọc, sửa, xoá rộng hơn ý muốn.
function checkConditions({ where, whereIn } = {}) {
  const values = [...Object.entries(where || {}), ...Object.entries(whereIn || {}).flatMap(([column, list]) => [...list].map(value => [column, value]))];
  const missing = values.find(([, value]) => value === undefined);
  if (missing) throw new Error(`Điều kiện "${missing[0]}" đang là undefined.`);
}

// Phiên mất giữa chừng thì tự lưu hỏng trong im lặng: phải nói ra, và không tự tải lại trang kẻo mất bài đang viết.
function showExpiredNotice() {
  if (!document.body || document.getElementById('ipu-session-expired')) return;
  const note = document.createElement('div');
  note.id = 'ipu-session-expired';
  note.setAttribute('role', 'alert');
  note.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;z-index:100000;padding:14px 18px;border-radius:12px;background:#b42318;color:#fff;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer';
  note.textContent = 'Phiên đăng nhập đã hết, thay đổi chưa lưu (nếu có) sẽ KHÔNG được lưu. Nếu đang viết dở, hãy chép đoạn đó ra nơi khác, rồi tải lại trang để đăng nhập lại. (Bấm vào đây để ẩn.)';
  note.addEventListener('click', () => note.remove());
  document.body.appendChild(note);
}

export function createIpuGateway(config = {}, { pollMs = 30000, onExpired = showExpiredNotice } = {}) {
  // Để trống "url" nghĩa là cùng địa chỉ với web.
  const base = String(config.url || window.location.origin).replace(/\/+$/, '');
  const storage = createAuthStorage();
  const remembered = () => window.localStorage.getItem('ipu-remember-login') === 'true';
  const readSession = async () => {
    try { return JSON.parse(await storage.getItem(SESSION_KEY)) || null; } catch { return null; }
  };
  const bearer = token => (token ? { Authorization: `Bearer ${token}` } : {});
  // Phiên hết hạn vẫn gửi đi để máy chủ trả 401; bỏ mã thì lệnh đọc thành của khách và trả về rỗng.
  const tokenNow = async () => (await readSession())?.access_token;

  // Mã phiên máy chủ đã chấp nhận trong trang này; bị từ chối sau đó mới là "hết phiên giữa chừng".
  let accepted = null;

  // Không ném lỗi: trả { data, error } với error có message, status (0 = không tới được máy chủ) và code nếu có.
  async function request(path, { token, json, headers, asBlob, ...options } = {}) {
    try {
      const sent = token === undefined ? await tokenNow() : token;
      const response = await fetch(`${base}${path}`, {
        ...options,
        headers: { ...bearer(sent), ...(json === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        ...(json === undefined ? {} : { body: JSON.stringify(json) }),
      });
      if (sent && response.ok) accepted = sent;
      else if (sent && response.status === 401 && sent === accepted && path !== '/api/auth/logout') {
        accepted = null;
        onExpired();
      }
      if (response.ok && asBlob) return { data: await response.blob(), error: null };
      const body = await response.json().catch(() => null);
      if (response.ok && body) return { data: body, error: null };
      const detail = typeof body?.error === 'string' ? { message: body.error } : body?.error;
      return { data: null, error: { message: `Máy chủ trả lỗi ${response.status}.`, ...detail, status: response.status, statusCode: response.status } };
    } catch (error) {
      return { data: null, error: { message: `Failed to fetch: ${error.message}`, name: 'AuthRetryableFetchError', status: 0 } };
    }
  }

  // Đếm lệnh đọc hỏng vì mạng hoặc máy chủ: lần tải có lỗi như vậy không được coi là đã có bản mới nhất.
  let failedReads = 0;
  async function query(body) {
    const { data, error } = await request('/api/data', { method: 'POST', json: body });
    if (!error) return { data: data.data, error: null };
    if (body.op === 'select' && (!error.status || error.status >= 500)) failedReads += 1;
    return { data: null, error };
  }
  const run = (op, table, { where, whereIn, order, limit, returning, one } = {}, more = {}) => {
    checkConditions({ where, whereIn });
    return query({ op, table, where, whereIn, order, limit, returning, one, ...more });
  };

  // Đủ dùng cho readRowsIncrementally: from().select() rồi .in(), await được.
  const selection = (table, columns, whereIn) => ({
    in: (column, values) => selection(table, columns, { ...whereIn, [column]: values }),
    then: (done, failed) => run('select', table, { whereIn }, { columns }).then(done, failed),
  });
  const rows = { from: table => ({ select: columns => selection(table, columns) }) };

  const objectPath = path => String(path).split('/').map(encodeURIComponent).join('/');
  const storagePath = signed => (signed ? `${base}/storage/v1${signed}` : null);
  const files = bucket => {
    const root = `/storage/v1/object`;
    return {
      // Gửi tệp làm thân yêu cầu; máy chủ này không nhận multipart.
      async upload(path, file, { upsert = false, contentType } = {}) {
        const { data, error } = await request(`${root}/${bucket}/${objectPath(path)}`, {
          method: 'POST', body: file,
          headers: { 'Content-Type': file?.type || contentType || 'application/octet-stream', 'x-upsert': String(Boolean(upsert)) },
        });
        return error ? { data: null, error } : { data: { path: data.path, fullPath: data.Key }, error: null };
      },
      download: path => request(`${root}/${bucket}/${objectPath(path)}`, { asBlob: true }),
      remove: paths => request(`${root}/${bucket}`, { method: 'DELETE', json: { prefixes: paths } }),
      async createSignedUrl(path, expiresIn) {
        const { data, error } = await request(`${root}/sign/${bucket}/${objectPath(path)}`, { method: 'POST', json: { expiresIn } });
        return error ? { data: null, error } : { data: { signedUrl: storagePath(data.signedURL) }, error: null };
      },
      async createSignedUrls(paths, expiresIn) {
        const { data, error } = await request(`${root}/sign/${bucket}`, { method: 'POST', json: { paths, expiresIn } });
        return error ? { data: null, error } : { data: data.map(item => ({ path: item.path, error: item.error, signedUrl: storagePath(item.signedURL) })), error: null };
      },
      getPublicUrl: path => ({ data: { publicUrl: `${base}${root}/public/${bucket}/${objectPath(path)}` } }),
    };
  };

  // Số phiên bản đã có trên màn hình. Chỉ lần tải thành công mới đổi; người hỏi định kỳ chỉ so sánh.
  let seen = null, signalled = null, asks = 0, gap = 1, started = 0, committed = 0;
  async function syncChanges() {
    const order = ++started, failuresBefore = failedReads;
    const { data } = await tokenNow() ? await request('/api/changes') : { data: null };
    return () => {
      if (!data || failedReads !== failuresBefore || order < committed) return;
      committed = order;
      seen = data.version;
      signalled = null;
    };
  }

  // Thay realtime: hỏi số phiên bản, chỉ khi tab đang hiện. Khác số đã ghi nhớ thì gọi onChange({});
  // lần tải sau đó không thành (hoặc web bỏ qua) thì báo lại, thưa dần để đỡ tốn băng thông.
  function watchChanges(channelName, onChange) {
    let stopped = false, asking = false;
    const ask = async () => {
      if (stopped || asking || document.hidden || !(await tokenNow())) return;
      asking = true;
      try {
        const { data, error } = await request('/api/changes');
        if (error) { if (error.status === 401 || error.status === 403) stop(); return; }
        if (stopped || data.version === seen) return;
        if (data.version !== signalled) {
          signalled = data.version;
          gap = 1;
        } else {
          if (++asks < gap) return;
          gap = Math.min(gap * 2, MAX_REPEAT_GAP);
        }
        asks = 0;
        onChange({});
      } finally { asking = false; }
    };
    const timer = setInterval(ask, pollMs);
    document.addEventListener('visibilitychange', ask);
    function stop() {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', ask);
    }
    return stop;
  }

  const missingSession = () => ({ message: 'Auth session missing!', name: 'AuthSessionMissingError', status: 400 });
  const userOf = token => request('/api/auth/user', { token });
  async function keep(token, user) {
    const session = { access_token: token, user };
    await storage.setItem(SESSION_KEY, JSON.stringify(session));
    accepted = token;
    globalThis.document?.getElementById?.('ipu-session-expired')?.remove();
    return { data: { user, session }, error: null };
  }
  const refused = error => ({ data: { user: null, session: null }, error });
  const auth = {
    async getUser() {
      const token = await tokenNow();
      if (!token) return refused(missingSession());
      const { data, error } = await userOf(token);
      return error ? refused(error) : { data: { user: data.user }, error: null };
    },
    getSession: async () => ({ data: { session: await readSession() }, error: null }),
    async signInWithPassword({ email, password }) {
      const { data, error } = await request('/api/auth/login', { method: 'POST', token: '', json: { email, password, remember: remembered() } });
      // Đổi sang mã lỗi của Supabase để web chọn đúng lời báo.
      if (error) return refused(error.code === 'invalid' ? { ...error, code: 'invalid_credentials' } : error);
      return keep(data.access_token, data.user);
    },
    // Sau đăng nhập bằng số điện thoại. Máy chủ này không có refresh token.
    async setSession({ access_token: token }) {
      const { data, error } = await userOf(token);
      return error ? refused(error) : keep(token, data.user);
    },
    async signOut() {
      const token = await tokenNow();
      const { error } = token ? await request('/api/auth/logout', { method: 'POST', token }) : { error: null };
      await storage.removeItem(SESSION_KEY);
      accepted = null;
      return { error };
    },
    async updateUser({ password }) {
      const { data, error } = await request('/api/auth/password', { method: 'POST', json: { password } });
      return error ? refused(error) : { data: { user: data.user }, error: null };
    },
  };

  return {
    versionedChanges: true,
    syncChanges,
    read: async (table, columns, options) => run('select', table, options, { columns }),
    // Máy chủ trả đủ mọi dòng trong một lần, không cần đọc theo trang.
    readAll: async (table, columns) => run('select', table, {}, { columns }),
    readChanged: async (table, cache, { whereIn } = {}) => {
      checkConditions({ whereIn });
      return readRowsIncrementally(rows, table, cache, {
        fetchBatchSize: 500, pageSize: Infinity,
        ...(whereIn ? { filter: query => Object.entries(whereIn).reduce((built, [column, values]) => built.in(column, values), query) } : {}),
      });
    },
    insert: async (table, values, options) => run('insert', table, options, { values }),
    update: async (table, values, options) => run('update', table, options, { values }),
    upsert: async (table, values, { onConflict, ...options } = {}) => run('upsert', table, options, { values, onConflict }),
    remove: async (table, options) => run('delete', table, options),
    rpc: (fn, args) => query({ op: 'rpc', fn, args }),
    files,
    signUrls: (bucket, paths, expiresIn, cache) => createSignedUrlMap({ from: files }, bucket, paths, expiresIn, cache),
    watchChanges,
    auth,
    callFunction(name, { token, headers, body, ...options } = {}) {
      // Đăng nhập bằng số điện thoại: gửi kèm lựa chọn "ghi nhớ đăng nhập" để máy chủ cấp phiên dài.
      if (name === 'ipu-student-login' && remembered() && body) {
        const input = JSON.parse(body);
        if (input.action === 'signIn') body = JSON.stringify({ ...input, remember: true });
      }
      // Mất mạng thì trả như máy chủ lỗi, để web hiện lời báo tiếng Việt thay vì "Failed to fetch".
      return fetch(`${base}/functions/v1/${name}`, { ...options, body, headers: { 'Content-Type': 'application/json', ...bearer(token), ...headers } })
        .catch(() => new Response(JSON.stringify({ error: 'Máy chủ đang không phản hồi, vui lòng thử lại sau.' }), { status: 503 }));
    },
  };
}
