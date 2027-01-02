// Kho tệp, thay cho Supabase Storage. Địa chỉ giữ dạng /storage/v1/object/... vì web và dữ liệu cũ dựa vào dạng đó.
// Quyền: dòng trong storage.objects chịu RLS như cũ. Nội dung nằm ở <filesDir>/<bucket>/<mã ngẫu nhiên>,
// nên tên người dùng đặt không bao giờ trở thành đường dẫn trên đĩa.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream';
import { asUser } from './db.mjs';

const PREFIX = '/storage/v1/object';
const DEFAULT_LIMIT = 50 * 1024 * 1024; // như mặc định của Supabase
const MAX_SIGN_SECONDS = 7 * 24 * 3600;
const MAX_PATHS = 1000;
// Chỉ những loại này được mở ngay trong trình duyệt; còn lại (HTML, SVG...) bắt tải về để không chạy được mã.
// Liệt kê đích danh: một kiểu kiểu "video/x+xml" được trình duyệt đọc như XML và chạy được mã.
const INLINE = /^(image\/(png|jpeg|jpg|gif|webp|avif)|audio\/(webm|ogg|mp4|mpeg|wav)|video\/(mp4|webm|ogg|quicktime)|application\/pdf)$/;
const NO_SANDBOX = /^(audio\/|video\/|application\/pdf$)/; // trình phát và trình xem PDF không chạy trong sandbox
const MAX_UPLOADS_PER_USER = 4;
const BLOB = /^[0-9a-f-]{36}$/;

export class FileError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new FileError(status, message); };
const notFound = () => fail(404, 'Không tìm thấy tệp.');

function objectName(value) {
  const ok = typeof value === 'string' && value.length > 0 && value.length <= 1024 && !/[\u0000-\u001f\\]/.test(value)
    && value.split('/').every(part => part && part !== '.' && part !== '..');
  return ok ? value : fail(400, 'Tên tệp không hợp lệ.');
}
const decode = part => { try { return decodeURIComponent(part); } catch { return fail(400, 'Đường dẫn không hợp lệ.'); } };
const encodePath = name => name.split('/').map(encodeURIComponent).join('/');

export function createFiles({ db, authDb, directory, secret, now = () => Date.now() }) {
  const sign = (bucket, name, expires) => createHmac('sha256', secret).update(`${bucket}\n${name}\n${expires}`).digest('base64url');
  const blobPath = (bucket, blob) => join(directory, bucket, blob);

  async function bucketInfo(id) {
    const { rows } = await authDb.query('select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = $1', [id]);
    // id đã có trong bảng mới được dùng làm tên thư mục.
    return rows.length && /^[a-z0-9-]+$/.test(rows[0].id) ? rows[0] : fail(404, 'Không có kho tệp này.');
  }

  async function receive(request, file, limit) {
    const handle = await open(file, 'wx');
    let size = 0;
    try {
      for await (const chunk of request) {
        size += chunk.length;
        // Đọc bỏ phần thừa để người gửi còn nhận được câu trả lời; thừa quá nhiều thì cắt.
        if (size <= limit) await handle.write(chunk);
        else if (size > limit + DEFAULT_LIMIT) break;
      }
    } finally { await handle.close(); }
    return size <= limit ? size : fail(413, 'Tệp quá lớn.');
  }

  const uploading = new Map(); // mã người dùng → số tệp đang tải lên
  async function upload(request, userId, bucketId, name) {
    if (!userId) fail(401, 'Vui lòng đăng nhập.');
    if ((uploading.get(userId) || 0) >= MAX_UPLOADS_PER_USER) fail(429, 'Đang tải quá nhiều tệp cùng lúc.');
    uploading.set(userId, (uploading.get(userId) || 0) + 1);
    try {
      return await store(request, userId, bucketId, name);
    } finally {
      if (uploading.get(userId) > 1) uploading.set(userId, uploading.get(userId) - 1);
      else uploading.delete(userId);
    }
  }

  async function store(request, userId, bucketId, name) {
    const bucket = await bucketInfo(bucketId);
    const type = String(request.headers['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const allowed = bucket.allowed_mime_types;
    if (allowed?.length && !allowed.some(item => item === type || (item.endsWith('/*') && type.startsWith(item.slice(0, -1))))) fail(415, 'Loại tệp không được phép.');
    const replace = request.headers['x-upsert'] === 'true';
    await mkdir(join(directory, bucket.id), { recursive: true });
    const blob = randomUUID();
    const target = blobPath(bucket.id, blob);
    const temporary = `${target}.part`;
    let previous, saved = false;
    try {
      const size = await receive(request, temporary, Number(bucket.file_size_limit) || DEFAULT_LIMIT);
      await rename(temporary, target);
      const metadata = JSON.stringify({ blob, size, mimetype: type });
      await asUser(db, userId, async tx => {
        const values = [bucket.id, name, userId, metadata];
        const insert = 'insert into storage.objects (bucket_id, name, owner, metadata) values ($1, $2, $3, $4::jsonb)';
        if (!replace) return tx.query(insert, values);
        previous = (await tx.query(`select metadata ->> 'blob' as blob from storage.objects where bucket_id = $1 and name = $2`, [bucket.id, name])).rows[0]?.blob;
        return tx.query(`${insert} on conflict (bucket_id, name) do update set metadata = excluded.metadata, updated_at = now()`, values);
      });
      saved = true;
    } catch (error) {
      if (error.code === '23505') fail(409, 'The resource already exists');
      if (error.code === '42501') fail(403, 'new row violates row-level security policy');
      throw error;
    } finally {
      await rm(temporary, { force: true });
      if (!saved) await rm(target, { force: true });
    }
    if (previous && BLOB.test(previous)) await rm(blobPath(bucket.id, previous), { force: true });
    return { path: name, Key: `${bucket.id}/${name}` };
  }

  async function remove(userId, bucketId, prefixes) {
    if (!userId) fail(401, 'Vui lòng đăng nhập.');
    if (!Array.isArray(prefixes) || prefixes.length > MAX_PATHS) fail(400, 'Danh sách tệp không hợp lệ.');
    const bucket = await bucketInfo(bucketId);
    const names = prefixes.map(objectName);
    const { rows } = await asUser(db, userId, tx => tx.query(
      `delete from storage.objects where bucket_id = $1 and name = any($2) returning name, metadata ->> 'blob' as blob`, [bucket.id, names]));
    for (const row of rows) if (BLOB.test(row.blob || '')) await rm(blobPath(bucket.id, row.blob), { force: true });
    return rows.map(row => ({ name: row.name, bucket_id: bucket.id }));
  }

  // Link tạm: chỉ ký cho tệp mà người này đọc được theo RLS.
  async function signUrls(userId, bucketId, paths, expiresIn) {
    if (!userId) fail(401, 'Vui lòng đăng nhập.');
    if (!Array.isArray(paths) || paths.length > MAX_PATHS) fail(400, 'Danh sách tệp không hợp lệ.');
    if (!Number.isInteger(expiresIn) || expiresIn <= 0 || expiresIn > MAX_SIGN_SECONDS) fail(400, 'Thời hạn không hợp lệ.');
    const bucket = await bucketInfo(bucketId);
    const names = paths.map(objectName);
    const { rows } = await asUser(db, userId, tx => tx.query('select name from storage.objects where bucket_id = $1 and name = any($2)', [bucket.id, names]));
    const visible = new Set(rows.map(row => row.name));
    const expires = Math.floor(now() / 1000) + expiresIn;
    return names.map(path => (visible.has(path)
      ? { path, error: null, signedURL: `/object/sign/${bucket.id}/${encodePath(path)}?token=${expires}.${sign(bucket.id, path, expires)}` }
      : { path, error: 'Không tìm thấy tệp.', signedURL: null }));
  }

  function checkToken(bucket, name, token) {
    const [expires, signature] = String(token || '').split('.');
    const expected = Buffer.from(sign(bucket, name, Number(expires)));
    const given = Buffer.from(signature || '');
    if (!(Number(expires) * 1000 > now()) || given.length !== expected.length || !timingSafeEqual(given, expected)) fail(400, 'Link tệp đã hết hạn hoặc không đúng.');
  }

  async function send(request, response, bucket, name, { download, cache }) {
    const { rows } = await authDb.query('select metadata from storage.objects where bucket_id = $1 and name = $2', [bucket, name]);
    const { blob, mimetype } = rows[0]?.metadata || {};
    if (!BLOB.test(blob || '')) notFound();
    const file = blobPath(bucket, blob);
    const { size } = await stat(file).catch(notFound);
    const inline = INLINE.test(mimetype || '');
    const headers = {
      'Content-Type': mimetype || 'application/octet-stream',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
      ...(inline && NO_SANDBOX.test(mimetype) ? {} : { 'Content-Security-Policy': "default-src 'none'; sandbox" }),
    };
    if (download !== null || !inline) {
      const filename = download || name.split('/').pop();
      headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16)}`)}`;
    }
    // Nghe, xem lại từng đoạn (tua ghi âm, video).
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
    let start = 0, end = size - 1, status = 200;
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
      if (start > end) { response.writeHead(416, { 'Content-Range': `bytes */${size}` }); return response.end(); }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
    headers['Content-Length'] = size ? end - start + 1 : 0;
    response.writeHead(status, headers);
    if (request.method === 'HEAD' || !size) return response.end();
    // pipeline đóng tệp cả khi người xem ngắt giữa chừng (tua, đóng video).
    pipeline(createReadStream(file, { start, end }), response, () => {});
  }

  // Trả false nếu không phải địa chỉ kho tệp. `userOf` trả mã người dùng (null nếu không gửi phiên).
  return async function handle(request, response, { url, userOf, readJson }) {
    if (!url.pathname.startsWith(`${PREFIX}/`)) return false;
    const json = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      response.end(JSON.stringify(body));
    };
    const parts = url.pathname.slice(PREFIX.length + 1).split('/').map(decode);
    const mode = parts[0] === 'public' || parts[0] === 'sign' ? parts.shift() : '';
    const bucket = parts.shift() || '';
    const rest = parts.join('/');
    const reading = request.method === 'GET' || request.method === 'HEAD';
    const download = url.searchParams.get('download');

    if (mode === 'public' && reading) {
      if (!(await bucketInfo(bucket)).public) notFound();
      await send(request, response, bucket, objectName(rest), { download, cache: 'public, max-age=3600' });
    } else if (mode === 'sign' && reading) {
      const name = objectName(rest);
      checkToken(bucket, name, url.searchParams.get('token'));
      await send(request, response, (await bucketInfo(bucket)).id, name, { download, cache: 'private, max-age=3600' });
    } else if (mode === 'sign' && request.method === 'POST' && rest) {
      // Dạng một tệp của supabase-js (createSignedUrl).
      const userId = await userOf();
      const [item] = await signUrls(userId, bucket, [rest], (await readJson()).expiresIn);
      if (!item.signedURL) notFound();
      json(200, { signedURL: item.signedURL });
    } else if (mode === 'sign' && request.method === 'POST') {
      const userId = await userOf();
      const { paths, expiresIn } = await readJson();
      json(200, await signUrls(userId, bucket, paths, expiresIn));
    } else if (!mode && request.method === 'DELETE' && !rest) {
      const userId = await userOf();
      json(200, await remove(userId, bucket, (await readJson()).prefixes));
    } else if (!mode && request.method === 'POST') {
      json(200, await upload(request, await userOf(), bucket, objectName(rest)));
    } else if (!mode && reading) {
      const userId = await userOf();
      if (!userId) fail(401, 'Vui lòng đăng nhập.');
      const id = (await bucketInfo(bucket)).id, name = objectName(rest);
      const { rows } = await asUser(db, userId, tx => tx.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [id, name]));
      if (!rows.length) notFound();
      await send(request, response, id, name, { download, cache: 'no-store' });
    } else notFound();
    return true;
  };
}
