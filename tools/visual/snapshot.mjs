// Chụp màn hình bản demo để so trước/sau khi dọn code. Chỉ cần Node 22 và Google Chrome.
//   node tools/visual/snapshot.mjs <thư-mục-ảnh> [--app public/app] [--only <tên chứa>]
//   CHROME=/đường/dẫn/chrome nếu Chrome nằm chỗ khác.
// Ảnh demo không phủ: hộp thoại, hover, focus, dữ liệu thật.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? '' : args.splice(at, 2)[1]; };
const appDir = path.resolve(option('--app') || fileURLToPath(new URL('../../public/app', import.meta.url)));
const only = option('--only');
if (!args[0]) { console.error('Cách dùng: node tools/visual/snapshot.mjs <thư-mục-ảnh> [--app public/app] [--only tên]'); process.exit(2); }
const outDir = path.resolve(args[0]);

// Sau tên màn hình có thể thêm tham số như trên thanh địa chỉ (&id=…&studentId=…).
const SCREENS = {
  '': ['login'],
  student: ['dashboard', 'course', 'results', 'certificate', 'profile', 'writing', 'speaking',
    'feedback-view&id=wt1-city', 'class-progress'],
  teacher: ['queue', 'teacher-marking', 'marking', 'classes', 'teacher-documents', 'students', 'leave',
    'marking&id=wt1-city&studentId=HV-001', 'marking&id=wt2-tech&studentId=HV-001', 'speaking-marking&id=s7-video4&studentId=HV-001',
    'class-detail', 'class-progress', 'student-detail&studentId=HV-001'],
  academic: ['curricula', 'academic-classes', 'academic-progress', 'resources', 'curriculum-edit'],
  advisor: ['advisor-dashboard', 'advisor-crm', 'advisor-classes', 'advisor-certificate-templates', 'advisor-calendar', 'class-info'],
  superintendent: ['executive-staff'],
};
const SIZES = { desktop: { width: 1440, height: 900, mobile: false }, mobile: { width: 390, height: 844, mobile: true } };

// Cố định giờ, số ngẫu nhiên và tắt chuyển động để hai lần chụp cùng một mã cho ra cùng một ảnh.
const FREEZE = `(() => {
  const RealDate = Date, fixed = new RealDate('2026-07-28T09:00:00+07:00').getTime();
  globalThis.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(fixed); }
    static now() { return fixed; }
  };
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';
    document.head.append(style);
  });
})();`;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer(async (request, response) => {
  const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (name === '/auth-config.json') return response.writeHead(200, { 'content-type': 'application/json' }).end('{"enabled":false}');
  const file = path.join(appDir, name === '/' ? 'index.html' : name);
  try {
    if (!file.startsWith(appDir + path.sep)) throw new Error('outside');
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const chromePath = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
if (!chromePath) { console.error('Không tìm thấy Chrome. Đặt biến CHROME=/đường/dẫn/chrome'); process.exit(2); }
const profile = await mkdtemp(path.join(tmpdir(), 'ipu-visual-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars',
  '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-antialiasing',
  '--disable-gpu', '--disable-partial-raster', '--disable-skia-runtime-opts',
  // Không ra Internet: chỉ đọc được máy chủ tạm ở trên.
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((resolve, reject) => {
  let log = '';
  chrome.stderr.on('data', chunk => { log += chunk; const found = log.match(/DevTools listening on (ws:\S+)/); if (found) resolve(found[1]); });
  chrome.on('exit', () => reject(new Error(`Chrome thoát sớm:\n${log}`)));
});
const socket = new WebSocket(wsUrl);
await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
let nextId = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data), waiting = pending.get(message.id);
  if (!waiting) return;
  pending.delete(message.id);
  if (message.error) waiting.reject(new Error(message.error.message)); else waiting.resolve(message.result);
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  pending.set(++nextId, { resolve, reject });
  socket.send(JSON.stringify({ id: nextId, method, params, sessionId }));
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function shoot(role, screen, size) {
  // Mỗi ảnh một ngữ cảnh riêng: không mang localStorage, cache sang ảnh khác.
  const { browserContextId } = await send('Target.createBrowserContext');
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const run = (method, params) => send(method, params, sessionId);
    const evaluate = async expression => (await run('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
    const { width, height, mobile } = SIZES[size];
    await run('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await run('Page.enable');
    await run('Page.addScriptToEvaluateOnNewDocument', { source: FREEZE });
    await run('Page.navigate', { url: role ? `${origin}/?role=${role}&screen=${screen}` : `${origin}/` });
    const deadline = Date.now() + 20000;
    while (!(await evaluate(`document.querySelector('#app')?.getAttribute('aria-busy') === 'false'`))) {
      if (Date.now() > deadline) throw new Error('app không khởi động xong');
      await sleep(100);
    }
    await evaluate(`document.fonts.ready.then(() => Promise.all([...document.images].map(image => image.decode().catch(() => {}))))`);
    // Chụp đến khi 3 ảnh liên tiếp giống hệt nhau.
    let previous = '', same = 0;
    while (same < 2) {
      if (Date.now() > deadline) { console.warn(`  ! ${role}/${screen} ${size}: màn hình không đứng yên`); break; }
      await sleep(350);
      const { data } = await run('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      same = data === previous ? same + 1 : 0;
      previous = data;
    }
    return { png: Buffer.from(previous, 'base64'), text: await evaluate(`document.querySelector('#app').innerText.length`) };
  } finally {
    await send('Target.disposeBrowserContext', { browserContextId });
  }
}

let count = 0, failed = 0;
try {
  await mkdir(outDir, { recursive: true });
  for (const [role, screens] of Object.entries(SCREENS)) for (const screen of screens) for (const size of Object.keys(SIZES)) {
    const name = `${role || 'guest'}--${screen.replace(/[^a-z0-9-]+/g, '_')}--${size}`;
    if (only && !name.includes(only)) continue;
    try {
      const { png, text } = await shoot(role, screen, size);
      await writeFile(path.join(outDir, `${name}.png`), png);
      count += 1;
      console.log(`${name}  (${text} ký tự)`);
    } catch (error) { failed += 1; console.error(`LỖI ${name}: ${error.message}`); }
  }
} finally {
  chrome.removeAllListeners('exit');
  const closed = new Promise(resolve => chrome.once('exit', resolve));
  chrome.kill();
  await closed;
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`Đã chụp ${count} ảnh vào ${outDir}${failed ? `, lỗi ${failed}` : ''}`);
process.exit(failed ? 1 : 0);
