// Triển khai máy chủ riêng: phục vụ web, cấu hình đăng nhập, tài khoản Tổng tài đầu tiên, sao lưu và khôi phục.
import { readFileSync as readText } from 'node:fs';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { ensureFirstAdmin } from '../../server/src/admin.mjs';
import { createApp } from '../../server/src/app.mjs';
import { migrate } from '../../server/src/migrate.mjs';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// Gửi đường dẫn nguyên văn: fetch() tự gộp ".." trước khi gửi.
function raw(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const call = httpRequest({ host: '127.0.0.1', port, path, method, headers }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
    });
    call.on('error', reject);
    call.end(body);
  });
}
async function listen(handler) {
  const server = createServer(handler);
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return server;
}

describe('phục vụ web', () => {
  let home, server, port;
  const script = `export const a = '${'x'.repeat(5000)}';\n`;
  const get = (path, options) => raw(port, path, options);
  before(async () => {
    home = await mkdtemp(join(tmpdir(), 'ipu-web-'));
    const web = join(home, 'app');
    await mkdir(join(web, 'src'), { recursive: true });
    await mkdir(join(web, '.an'), { recursive: true });
    await writeFile(join(home, 'bi-mat.js'), 'BI_MAT');
    await writeFile(join(web, 'index.html'), '<!doctype html><title>IPU</title>');
    await writeFile(join(web, 'src', 'startup.js'), script);
    await writeFile(join(web, 'app.css'), 'body{}');
    await writeFile(join(web, 'chu.woff2'), 'font');
    await writeFile(join(web, '.env'), 'BI_MAT');
    await writeFile(join(web, '.an', 'giau.js'), 'BI_MAT');
    await writeFile(join(web, 'build-css.sh'), 'BI_MAT');
    await writeFile(join(web, 'auth-config.json'), '{"backend":"tu-tep"}');
    await symlink(join(home, 'bi-mat.js'), join(web, 'lien-ket.js'));
    const db = { query: async () => ({ rows: [] }) };
    server = await listen(createApp({ db, authDb: db, webDir: web }));
    port = server.address().port;
  });
  after(async () => { server?.close(); await rm(home, { recursive: true, force: true }); });

  test('trang chủ, tệp tĩnh, đúng loại nội dung và header bảo vệ', async () => {
    const page = await get('/');
    assert.equal(page.status, 200);
    assert.equal(page.headers['content-type'], 'text/html; charset=utf-8');
    assert.match(String(page.body), /<title>IPU/);
    assert.equal((await get('/index.html')).status, 200);
    assert.equal((await get('/src/startup.js')).headers['content-type'], 'text/javascript; charset=utf-8');
    assert.equal((await get('/app.css')).headers['content-type'], 'text/css; charset=utf-8');
    assert.equal((await get('/chu.woff2')).headers['content-type'], 'font/woff2');
    assert.equal(page.headers['x-content-type-options'], 'nosniff');
    assert.equal(page.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(page.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.match(page.headers['strict-transport-security'], /max-age=\d+/);
    const csp = page.headers['content-security-policy'];
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /script-src 'self'(;|$)/);
    assert.match(csp, /frame-ancestors 'self'/);
    assert.match(csp, /object-src 'none'/);
    assert.equal(page.headers['access-control-allow-origin'], undefined);
  });

  test('bộ nhớ đệm: ?v= giữ lâu, còn lại hỏi lại và trả 304', async () => {
    assert.equal((await get('/src/startup.js?v=7')).headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal((await get('/?v=7')).headers['cache-control'], 'no-cache');
    const first = await get('/src/startup.js');
    assert.equal(first.headers['cache-control'], 'no-cache');
    const again = await get('/src/startup.js', { headers: { 'If-None-Match': first.headers.etag } });
    assert.equal(again.status, 304);
    assert.equal(again.body.length, 0);
  });

  test('nén gzip khi trình duyệt nhận, HEAD không có thân', async () => {
    const packed = await get('/src/startup.js', { headers: { 'Accept-Encoding': 'gzip, deflate, br' } });
    assert.equal(packed.headers['content-encoding'], 'gzip');
    assert.equal(packed.headers.vary, 'Accept-Encoding');
    assert.ok(packed.body.length < 500);
    assert.equal(String(gunzipSync(packed.body)), script);
    const plain = await get('/src/startup.js');
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(String(plain.body), script);
    assert.notEqual(plain.headers.etag, packed.headers.etag);
    const head = await get('/src/startup.js', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assert.equal(Number(head.headers['content-length']), Buffer.byteLength(script));
  });

  test('không ra được ngoài thư mục web, không đọc được tệp ẩn hay tệp không phải của web', async () => {
    for (const path of ['/../bi-mat.js', '/%2e%2e/bi-mat.js', '/..%2fbi-mat.js', '/src/../../bi-mat.js', '//etc/passwd', '/src/%2e%2e%2f%2e%2e%2fbi-mat.js',
      '/.env', '/%2eenv', '/.an/giau.js', '/build-css.sh', '/lien-ket.js', '/src', '/src/', '/%', '/src/startup.js%00.css', '/constructor', '/__proto__']) {
      const answer = await get(path);
      assert.equal(answer.status, 404, path);
      assert.doesNotMatch(String(answer.body), /BI_MAT|root:/, path);
    }
    assert.equal((await get('/src/startup.js', { method: 'POST' })).status, 404);
  });

  test('cấu hình đăng nhập do máy chủ trả, không lấy từ tệp; /api vẫn chạy', async () => {
    const config = await get('/auth-config.json');
    assert.equal(config.status, 200);
    assert.match(config.headers['content-type'], /^application\/json/);
    assert.equal(config.headers['cache-control'], 'no-store');
    assert.deepEqual(JSON.parse(config.body), { enabled: true, configured: true, authRequested: true, backend: 'ipu', url: '' });
    assert.deepEqual(JSON.parse((await get('/api/health')).body), { ok: true });
    assert.equal((await get('/api/khong-co')).status, 404);
  });

  test('web thật trong repo: mọi tệp index.html và các file JS nhắc tới đều tải được', async () => {
    const db = { query: async () => ({ rows: [] }) };
    const real = await listen(createApp({ db, authDb: db, webDir: join(ROOT, 'public/app') }));
    try {
      const page = String((await raw(real.address().port, '/')).body);
      const linked = [...page.matchAll(/(?:href|src)="\.\/([^"]+)"/g)].map(match => `/${match[1]}`);
      const modules = (await readdir(join(ROOT, 'public/app/src'))).map(name => `/src/${name}`);
      assert.ok(linked.length >= 4);
      for (const path of [...linked, ...modules]) assert.equal((await raw(real.address().port, path)).status, 200, path);
    } finally { real.close(); }
  });
});

describe('tài khoản Tổng tài đầu tiên', () => {
  let db, server, port;
  const EMAIL = 'Chu.Du.An@ipu.test';
  const PASSWORD = 'mat-khau-dai-cho-thu-1';
  const count = async () => Number((await db.query(`select count(*) as n from public.account_roles where role = 'superintendent'`)).rows[0].n);
  const post = async (path, body, token) => {
    const answer = await raw(port, path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    return { status: answer.status, body: JSON.parse(answer.body) };
  };
  before(async () => {
    db = await PGlite.create({ extensions: { pgcrypto } });
    await migrate(db);
    const asAuth = fn => db.transaction(async tx => { await tx.exec('set local role ipu_auth'); return fn(tx); });
    const authDb = { query: (sql, params) => asAuth(tx => tx.query(sql, params)), transaction: asAuth };
    server = await listen(createApp({ db, authDb }));
    port = server.address().port;
  });
  after(async () => { server?.close(); await db?.close(); });

  test('không đặt gì thì không làm gì; thiếu hoặc yếu thì từ chối và không tạo', async () => {
    assert.equal(await count(), 0);
    assert.equal((await ensureFirstAdmin(db, {})).status, 'skipped');
    for (const input of [{ email: EMAIL }, { password: PASSWORD }, { email: 'khong-phai-email', password: PASSWORD },
      { email: EMAIL, password: 'ngan-12' }, { email: EMAIL, password: 'á'.repeat(40) }]) {
      const result = await ensureFirstAdmin(db, input);
      assert.equal(result.status, 'refused');
      if (input.password) assert.ok(!result.message.includes(input.password));
    }
    assert.equal(await count(), 0);
  });

  test('email đã có người dùng thì không chiếm tài khoản đó', async () => {
    await db.query(`insert into auth.users (id, email, encrypted_password) values ('00000000-0000-4000-8000-00000000b001', 'da-co@ipu.test', 'x')`);
    assert.equal((await ensureFirstAdmin(db, { email: 'DA-CO@ipu.test', password: PASSWORD })).status, 'refused');
    assert.equal(await count(), 0);
    assert.equal((await db.query(`select encrypted_password from auth.users where email = 'da-co@ipu.test'`)).rows[0].encrypted_password, 'x');
  });

  test('database chưa có Tổng tài thì tạo một, đăng nhập và quản trị được', async () => {
    const result = await ensureFirstAdmin(db, { email: ` ${EMAIL} `, password: PASSWORD });
    assert.equal(result.status, 'created');
    assert.ok(!result.message.includes(PASSWORD) && !result.message.toLowerCase().includes(EMAIL.toLowerCase()));
    const login = await post('/api/auth/login', { email: EMAIL.toLowerCase(), password: PASSWORD });
    assert.equal(login.status, 200);
    const list = await post('/functions/v1/ipu-admin-staff', null, login.body.access_token);
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.staff.map(item => [item.email, item.roles, item.active]), [[EMAIL.toLowerCase(), ['superintendent'], true]]);
  });

  test('đã có Tổng tài thì biến môi trường còn đó cũng không tạo thêm hay đổi mật khẩu', async () => {
    assert.equal((await ensureFirstAdmin(db, { email: 'khac@ipu.test', password: PASSWORD })).status, 'exists');
    assert.equal((await ensureFirstAdmin(db, { email: EMAIL, password: 'mat-khau-khac-hoan-toan' })).status, 'exists');
    assert.equal(await count(), 1);
    assert.equal((await post('/api/auth/login', { email: EMAIL, password: PASSWORD })).status, 200);
  });
});

// Chạy đúng hai script với một `docker` giả ghi lại lệnh. pg_dump/pg_restore thật KHÔNG được thử ở đây.
describe('sao lưu và khôi phục', () => {
  let home, log, env;
  const FAKE = `#!/bin/sh
echo "$*" >> "$FAKE_LOG"
case "$*" in
  *" ps "*) [ "$FAKE_RUNNING" = 1 ] && echo ma-container ;;
  *" pg_dump "*) [ "$FAKE_FAIL" = dump ] && exit 1; echo BAN-CHUP-DATABASE ;;
  *pg_restore*--list*) cat >/dev/null; [ "$FAKE_FAIL" = list ] && exit 1; exit 0 ;;
  *pg_restore*--exit-on-error*) [ "$FAKE_FAIL" = restore ] && { cat >/dev/null; exit 1; }; cat > "$FAKE_LOG.db" ;;
  *pg_restore*) cat > "$FAKE_LOG.db" ;;
  *"-czf -"*) [ "$FAKE_FAIL" = tar ] && exit 1; tar -C "$FAKE_STORE" -czf - files ;;
  *"-xzf -"*) tar -C "$FAKE_STORE" -xzf - ;;
  *psql*) cat >/dev/null ;;
esac
exit 0
`;
  const script = (name, args = [], extra = {}) =>
    run('sh', [join(ROOT, 'server', name), ...args], { env: { ...env, ...extra } });
  const commands = async () => (await readFile(log, 'utf8')).trim().split('\n');
  const backups = async () => (await readdir(env.BACKUP_DIR).catch(() => [])).sort();
  before(async () => {
    home = await mkdtemp(join(tmpdir(), 'ipu-sao-luu-'));
    await mkdir(join(home, 'bin'));
    await mkdir(join(home, 'store', 'files', 'bucket'), { recursive: true });
    await writeFile(join(home, 'store', 'files', 'bucket', 'tep-1'), 'NOI-DUNG-TEP');
    await writeFile(join(home, 'bin', 'docker'), FAKE);
    await chmod(join(home, 'bin', 'docker'), 0o755);
    log = join(home, 'docker.log');
    env = { PATH: `${join(home, 'bin')}:${process.env.PATH}`, FAKE_LOG: log, FAKE_STORE: join(home, 'store'), BACKUP_DIR: join(home, 'backups') };
  });
  after(async () => { await rm(home, { recursive: true, force: true }); });

  test('sao lưu dừng web, chép database và tệp, bật web lại', async () => {
    await writeFile(log, '');
    await script('backup.sh');
    const [name] = await backups();
    assert.match(name, /^ipu-\d{8}-\d{6}$/);
    assert.equal(await readFile(join(env.BACKUP_DIR, name, 'database.dump'), 'utf8'), 'BAN-CHUP-DATABASE\n');
    const { stdout } = await run('tar', ['-tzf', join(env.BACKUP_DIR, name, 'files.tar.gz')]);
    assert.match(stdout, /files\/bucket\/tep-1/);
    const list = await commands();
    const at = text => list.findIndex(line => line.includes(text));
    assert.ok(at('stop app') >= 0 && at('stop app') < at('pg_dump') && at('pg_dump') < at('-czf') && at('-czf') < at('start app'));
  });

  test('sao lưu hỏng giữa chừng: báo lỗi, không để lại bản dở, vẫn bật web lại', async () => {
    for (const fail of ['dump', 'tar']) {
      await writeFile(log, '');
      const before = await backups();
      await new Promise(done => setTimeout(done, 1100)); // tên bản sao theo giây
      await assert.rejects(script('backup.sh', [], { FAKE_FAIL: fail }), fail);
      assert.deepEqual(await backups(), before);
      assert.ok((await commands()).at(-1).includes('start app'));
    }
  });

  test('khôi phục đòi xác nhận, đòi đủ hai tệp và bản chụp đọc được trước khi xoá gì', async () => {
    const [name] = await backups();
    const folder = join(env.BACKUP_DIR, name);
    for (const [args, extra] of [[[folder], {}], [[join(home, 'khong-co'), '--yes'], {}], [[folder, '--yes'], { FAKE_FAIL: 'list' }], [[], {}]]) {
      await writeFile(log, '');
      await assert.rejects(script('restore.sh', args, extra));
      assert.doesNotMatch((await readFile(log, 'utf8')), /drop database|-xzf|stop app/i);
    }
  });

  test('khôi phục dở dang thì sao lưu tự động không chụp và không bật web; bỏ qua bản chụp được khi database hỏng', async () => {
    const [name] = await backups();
    const folder = join(env.BACKUP_DIR, name);
    await new Promise(done => setTimeout(done, 1100));
    await assert.rejects(script('restore.sh', [folder, '--yes'], { FAKE_FAIL: 'restore' }));
    const count = (await backups()).length;
    await writeFile(log, '');
    await assert.rejects(script('backup.sh'), /khôi phục/i);
    assert.doesNotMatch(await readFile(log, 'utf8'), /start app|pg_dump/);
    assert.equal((await backups()).length, count);
    // Chạy lại khi đang dở: không chụp database dở thành "bản sao", không bật web giữa chừng.
    await writeFile(log, '');
    await new Promise(done => setTimeout(done, 1100));
    await assert.rejects(script('restore.sh', [folder, '--yes'], { FAKE_FAIL: 'restore' }));
    assert.doesNotMatch(await readFile(log, 'utf8'), /pg_dump|start app/);
    assert.equal((await backups()).length, count);
    // Web đã được bật lại sau lần dở (ví dụ cập nhật máy chủ): có thể đã có dữ liệu mới nên phải chụp.
    await writeFile(log, '');
    await new Promise(done => setTimeout(done, 1100));
    await assert.rejects(script('restore.sh', [folder, '--yes'], { FAKE_FAIL: 'restore', FAKE_RUNNING: '1' }));
    assert.match(await readFile(log, 'utf8'), /pg_dump/);
    await writeFile(log, '');
    await script('restore.sh', [folder, '--yes'], { SKIP_SNAPSHOT: '1', FAKE_FAIL: 'dump' });
    assert.doesNotMatch(await readFile(log, 'utf8'), /pg_dump/);
    await new Promise(done => setTimeout(done, 1100));
    await script('backup.sh'); // xong rồi thì sao lưu chạy lại bình thường
    for (const extra of await backups()) if (extra !== name) await rm(join(env.BACKUP_DIR, extra), { recursive: true, force: true });
  });

  test('khôi phục: giữ một bản hiện tại, dựng lại database, nạp tệp, xoá phiên đăng nhập, bật web', async () => {
    const [name] = await backups();
    const file = join(env.FAKE_STORE, 'files', 'bucket', 'tep-1');
    await writeFile(file, 'DA-BI-HONG');
    await writeFile(log, '');
    await new Promise(done => setTimeout(done, 1100));
    await script('restore.sh', [join(env.BACKUP_DIR, name), '--yes']);
    assert.equal(await readFile(file, 'utf8'), 'NOI-DUNG-TEP');
    assert.equal(await readFile(`${log}.db`, 'utf8'), 'BAN-CHUP-DATABASE\n');
    assert.equal((await backups()).length, 2); // bản chụp trước khi ghi đè
    const list = await commands();
    const after = (text, from) => { const found = list.findIndex((line, i) => i > from && line.includes(text)); assert.ok(found > from, text); return found; };
    let at = list.findIndex(line => line.includes('pg_dump'));
    for (const step of ['stop app', 'drop database', 'create database', 'psql', 'pg_restore --exit-on-error', 'ipu_server.sessions', '-xzf', 'start app']) at = after(step, at);
  });
});

test('image có công cụ chuyển dữ liệu, không có tệp chứa khoá của nó', () => {
  const read = name => readText(new URL(`../../${name}`, import.meta.url), 'utf8');
  assert.match(read('Dockerfile'), /^COPY server\/tools server\/tools$/m);
  assert.match(read('Dockerfile'), /^ENV FILES_DIR=\/app\/store\/files$/m); // công cụ chuyển không có mặc định
  assert.match(read('.dockerignore'), /^server\/tools\/\*\.env$/m);
});
