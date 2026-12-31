// Ghi lại mọi lệnh cầu nối gửi tới Supabase (bảng, điều kiện, RPC, kho tệp, đăng nhập, Edge Function) cùng kết quả trả
// về web, rồi so với bản đã chốt. Mỗi phương thức chạy cả khi từng lệnh bị lỗi hoặc không có dữ liệu.
// Cố ý đổi lệnh gọi: chạy lại với UPDATE_CALLS=1 để chốt bản mới. Muốn xem chi tiết: DUMP_CALLS=<file>.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = process.env.IPU_SRC || fileURLToPath(new URL('../public/app/src', import.meta.url));
const GOLDEN = new URL('./fixtures/supabase-calls.json', import.meta.url);

// ---- môi trường giả, cố định ----
const RealDate = Date;
const NOW = RealDate.parse('2026-07-28T02:00:00Z');
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
let uuid = 0;
Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: () => `uuid-${++uuid}` });
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
globalThis.window = { localStorage: store(), sessionStorage: store() };
globalThis.document = { baseURI: 'https://ipu.test/app/' };
console.warn = () => {};

let log, mode, ran;
const clean = value => {
  if (value instanceof Blob) return { blob: value.constructor.name, name: value.name, type: value.type, size: value.size };
  if (value instanceof Map) return { map: [...value].map(clean) };
  if (value instanceof Error) return { error: value.message };
  if (typeof value === 'function') return '[fn]';
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, v === undefined ? '[undefined]' : clean(v)]));
  return value === undefined ? '[undefined]' : value;
};
const row = () => ({
  id: 'id-1', student_id: 'HV-1', account_id: 'u1', active: true, display_name: 'Người thử', account_roles: [{ role: 'teacher' }],
  updated_at: '2026-07-01', version_number: 2, latest_version_number: 1, status: 'submitted', curriculum_id: 'cur-1',
  curriculum_revision_id: 'rev-1', revision_id: 'rev-1', session_count: 2, storage_path: 'a/b.pdf', folder_id: 'f1', parent_id: null,
  front_storage_path: 'cert/a.pdf', back_storage_path: 'cert/a.pdf', name: 'Tên', class_id: 'c1', title: 'Đề',
});
// Mỗi lần "chạy thật" một lệnh: bình thường, lỗi, hoặc rỗng (theo thứ tự chạy).
const result = (data, empty) => {
  const n = ran++;
  if (mode?.at === n && mode.kind === 'error') return { data: null, error: { message: `lỗi ${n}`, code: 'X' } };
  if (mode?.at === n && mode.kind === 'empty') return { data: empty, error: null };
  return { data, error: null };
};
const builder = (head) => {
  // Chỉ ghi câu lệnh được gửi thật (có await), theo thứ tự gửi.
  const chain = [head];
  const proxy = new Proxy({}, { get(_, method) {
    if (method === 'then') return (ok, fail) => {
      const one = chain.some(c => c[0] === 'single' || c[0] === 'maybeSingle');
      const isRpc = chain[0][0] === 'rpc';
      const out = result(one || isRpc ? row() : [row()], one || isRpc ? null : []);
      log.push(chain);
      return Promise.resolve(out).then(ok, fail);
    };
    return (...args) => { chain.push([method, ...clean(args)]); return proxy; };
  } });
  return proxy;
};
const op = (chain, data, empty = null) => { log.push(chain); return Promise.resolve(result(data, empty)); };
let realtimeHandler;
const fakeClient = {
  from: table => builder(['from', table]),
  rpc: (...args) => builder(['rpc', ...clean(args)]),
  storage: { from: bucket => ({
    upload: (...a) => op(['upload', bucket, ...clean(a)], {}),
    download: (...a) => op(['download', bucket, ...a], new Blob(['x'], { type: 'text/plain' })),
    remove: (...a) => op(['storage.remove', bucket, ...a], []),
    createSignedUrl: (...a) => op(['createSignedUrl', bucket, ...clean(a)], { signedUrl: `signed:${a[0]}` }),
    createSignedUrls: (paths, ttl) => op(['createSignedUrls', bucket, paths, ttl], paths.map(path => ({ path, signedUrl: `signed:${path}` })), []),
    getPublicUrl: path => { log.push(['getPublicUrl', bucket, path]); return { data: { publicUrl: `public:${path}` } }; },
  }) },
  auth: {
    getUser: () => op(['auth.getUser'], { user: { id: 'u1', email: 'a@ipu.vn' } }, { user: null }).then(r => r.data ? r : { ...r, data: { user: null } }),
    getSession: () => op(['auth.getSession'], { session: { access_token: 'tok', user: { id: 'u1' } } }, { session: null }).then(r => r.data ? r : { ...r, data: { session: null } }),
    signInWithPassword: a => op(['auth.signInWithPassword', a], { user: { id: 'u1', email: 'a@ipu.vn' } }, { user: null }),
    setSession: a => op(['auth.setSession', a], { user: { id: 'u1', email: 'a@ipu.vn' } }, { user: null }),
    signOut: () => op(['auth.signOut'], null),
    updateUser: a => op(['auth.updateUser', a], {}),
  },
  channel: name => { log.push(['channel', name]); const channel = {
    on: (type, filter, handler) => { log.push(['channel.on', type, filter]); realtimeHandler = handler; return channel; },
    subscribe: () => { log.push(['channel.subscribe']); return channel; },
  }; return channel; },
  removeChannel: () => { log.push(['removeChannel']); },
};
globalThis.__ipuFakeSupabase = { createClient: (url, key, options) => { log.push(['createClient', url, key, Object.keys(options.auth)]); return fakeClient; } };
globalThis.fetch = async (url, options = {}) => {
  const href = String(url);
  if (href.endsWith('auth-config.json')) return new Response(JSON.stringify({ enabled: true, url: 'https://sb.test', publishableKey: 'pk' }), { headers: { 'content-type': 'application/json' } });
  if (href.startsWith('data:')) return new Response(new Blob(['x'], { type: 'image/png' }));
  // Thứ tự khoá trong tuỳ chọn fetch không ảnh hưởng gì tới yêu cầu gửi đi.
  const sorted = o => Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
  log.push(['fetch', href, clean(sorted({ ...options, headers: sorted({ ...options.headers }) }))]);
  const n = ran++;
  if (mode?.at === n && mode.kind === 'error') return new Response('{"error":"lỗi mạng"}', { status: 500 });
  if (mode?.at === n && mode.kind === 'empty') return new Response('', { status: 200 });
  return new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', status: 'open', staff: [] }), { status: 200 });
};

// ---- nạp mã cầu nối, thay thư viện tải từ CDN bằng bản giả ----
const temp = await mkdtemp(join(tmpdir(), 'ipu-calls-'));
for (const name of await readdir(SRC)) {
  if (!['supabase-auth.js', 'data-gateway.js'].includes(name)) continue;
  const text = (await readFile(join(SRC, name), 'utf8')).replace("await import('https://esm.sh/@supabase/supabase-js@2')", 'globalThis.__ipuFakeSupabase');
  await writeFile(join(temp, name), text);
}
await writeFile(join(temp, 'package.json'), '{"type":"module"}');
const { createIpuAuthBridge } = await import(pathToFileURL(join(temp, 'supabase-auth.js')));

const file = () => new File(['pdf'], 'Bài mẫu (1).pdf', { type: 'application/pdf' });
const png = () => new File(['png'], 'ảnh.png', { type: 'image/png' });
const account = roles => ({ id: 'u1', roles });
const ids = { classId: 'c1', studentId: 'HV-1', classTaskId: 't1' };
const cur = { curriculumId: 'cur-1', revisionId: 'rev-1' };
// Mỗi mục: tên phương thức → danh sách bộ tham số.
const CASES = {
  signIn: [['hv-001', 'mk'], ['0901 234 567', 'mk'], ['tri', 'mk']],
  restoreSession: [[]],
  loadDomainData: [[account(['student'])], [account(['advisor'])], [null]],
  getDomainSnapshot: [[]],
  subscribeDomainChanges: [[() => log.push(['onChange'])]],
  saveStudentWorkspace: ['draft', 'submit', 'self-complete'].flatMap(mode => [[{ classTaskId: 't1', mode, contentHtml: '<p>x</p>', videoUrl: 'v', linkUrl: 'l', elapsedSeconds: 30, dueAt: '2026-07-01' }]]),
  createStudentExtraTask: [[{ classId: 'c1', taskType: 'wt1', title: ' Bài ' }]],
  submitStudentExtraWork: [[{ classId: 'c1', taskType: 'speaking', title: 'Bài', videoUrl: 'v' }]],
  checkGoogleDocAccess: [['https://docs.google.com/x']],
  uploadStudentExtraImage: [[{ file: png(), ...ids }]],
  createSignedStudentExtraImageUrl: [[{ path: 'a.png' }]],
  lockSubmissionForMarking: [[ids]],
  markExternalSubmissionReviewed: [[{ submissionVersionId: 'v1' }]],
  clearExternalSubmissionReview: [[{ submissionVersionId: 'v1' }]],
  saveClassTaskProgressOverride: [[{ ...ids, submissionStatus: 'late', markingStatus: 'marked' }]],
  saveTeacherFeedbackDraft: [[{ submissionVersionId: 'v1', contentHtml: 'x', criteria: ['a', 'a', ''], comments: [{ text: 'c', selectedTexts: ['s'] }, {}] }]],
  deleteTeacherFeedbackDraft: [[{ submissionVersionId: 'v1' }]],
  deleteSubmissionVersion: [[{ versionId: 'v1' }]],
  publishFeedback: [[{ ...ids, submissionVersionId: 'v1', contentHtml: 'x', criteria: ['a'], comments: [{ text: 'c' }] }], [ids]],
  updateStudentProfile: [[{ studentId: 'HV-1', fullName: 'A', phone: '1', needsSpecialAttention: false }]],
  updateEnrollment: [[{ ...ids, category: 'x', status: 'removed', removalReason: 'r' }]],
  updateClass: [[{ classId: 'c1', name: ' Lớp ', startsOn: '', scheduleDays: [1], status: 's', currentSession: 2, teacherAccountId: null, upsellCaredAt: 'd' }]],
  listAssignableTeachers: [[]], listAssignableAdvisors: [[]],
  createClass: [[{ classId: 'c1', name: 'L', ...cur, startsOn: 'd' }]],
  createImportClassDraft: [[{ classId: 'c1', name: 'L' }]],
  completeImportClassDraft: [[{ classId: 'c1', ...cur, startsOn: 'd', scheduleDays: [1] }]],
  applyCurriculumRevisionToClass: [[{ classId: 'c1', revisionId: 'rev-1' }]],
  assignCurriculumRevisionToClass: [[{ classId: 'c1', ...cur }]],
  setCurriculumRevisionStatus: [[{ revisionId: 'rev-1', status: 'draft' }]],
  deleteCurriculumRevision: [[{ revisionId: 'rev-1' }]],
  setCurriculumActive: [[{ curriculumId: 'cur-1', active: false }]],
  deleteCurriculum: [[{ curriculumId: 'cur-1' }]],
  createNextCurriculumRevision: [[{ curriculumId: 'cur-1', sourceRevisionId: 'rev-1' }]],
  publishCurriculumVersion: [[{ ...cur, mode: 'all' }]],
  saveCurriculumAs: [[{ sourceCurriculumId: 'a', sourceRevisionId: 'b', curriculumId: 'c', name: 'n' }]],
  ensureCurriculumRevision: [[{ curriculumId: 'cur-1', sessionCount: 3 }]],
  saveCourseScores: [[{ ...ids, scores: { a: '7', b: '', c: null } }], [{ ...ids, scores: {} }]],
  saveCrmRecord: [[{ studentId: 'HV-1', source: 's', feeTotal: '5', notes: 'n', archivedAt: null }]],
  createCrmStudent: [[{ studentId: 'HV-1', fullName: 'A' }]],
  deleteStudentPermanently: [[{ studentId: 'HV-1' }]],
  createStudentLogin: [[{ studentId: 'HV-1' }]],
  resetStudentLoginPassword: [[{ studentId: 'HV-1', password: 'p' }]],
  assignCrmStudentToClass: [[{ studentId: 'HV-1' }]],
  recordFeePayment: [[{ ...ids, amount: '10', paidOn: 'd' }]],
  createTeacherFolder: [[{ name: 'F' }]],
  updateTeacherFolder: [[{ folderId: 'f1', name: 'N', parentId: '' }]],
  deleteTeacherFolder: [[{ folderId: 'f1' }]],
  saveTeacherDocument: [[{ folderId: 'f1', name: 'D', externalUrl: 'u' }], [{ id: 'd1', folderId: 'f1', name: 'D', storagePath: 'p' }]],
  renameTeacherDocument: [[{ documentId: 'd1', name: 'N' }]],
  copyTeacherDocument: [[{ folderId: 'f1', name: 'N', externalUrl: 'u' }], [{ folderId: 'f1', name: 'N', storagePath: 'p', mimeType: 'application/pdf' }]],
  deleteTeacherDocument: [[{ documentId: 'd1', storagePath: 'p' }]],
  getTeacherDocumentSignedUrl: [[{ storagePath: 'p' }], [{ storagePath: 'p', downloadName: 'n' }]],
  saveFeedbackTemplate: [[{ name: 'n', contentHtml: 'x' }]],
  deleteFeedbackTemplate: [[{ templateId: 't' }]],
  uploadTeacherDocument: [[{ folderId: 'f1', file: file() }]],
  shareTeacherFolder: [[{ classId: 'c1', folderId: 'f1' }]],
  uploadCertificateTemplate: [[{ curriculumId: 'cur-1', file: file() }]],
  saveCalendarEntry: [[{ scope: 'class', classId: 'c1', startsOn: 'a', endsOn: 'b', title: 't' }]],
  saveStudentExamPlan: [[{ studentId: 'HV-1' }]],
  updateMasterCurriculumName: [[{ curriculumId: 'cur-1', name: 'n' }]],
  saveMasterSessionTitle: [[{ revisionId: 'rev-1', session: 1, title: 't' }]],
  saveCurriculumDeadlineRule: [[{ curriculumId: 'cur-1', taskKind: 'wt1', submitDays: 'course_end', markDays: '3' }]],
  saveClassTask: [[{ classId: 'c1', taskCode: 'x', session: 1, title: 't', taskKind: 'wt1' }]],
  uploadClassTaskImage: [[png(), 'c1']],
  countInlineTaskImages: [[]],
  moveInlineTaskImagesToStorage: [[]],
  createSignedCurriculumAssetUrl: [[{ path: 'a.png' }]],
  recordRealExamAttempt: [[{ studentId: 'HV-1', examDate: 'd', listening: 7 }]],
  saveCertificatePreference: [[{ studentId: 'HV-1', curriculumId: 'cur-1' }]],
  createCurriculum: [[{ curriculumId: 'cur-1', name: 'n', sessionCount: 2 }]],
  saveMasterTask: [[{ ...cur, taskCode: 'x', session: 1, taskKind: 'wt1', title: 't' }], [{ curriculumId: 'cur-1', taskCode: 'x' }]],
  createCurriculumTaskUpdate: [[{ curriculumId: 'cur-1', curriculumTaskId: 'i', taskCode: 'x', payload: {}, scope: 'all', effectiveAt: 'd' }]],
  applyDueCurriculumTaskUpdates: [[]],
  saveTaskType: [[{ taskKind: 'k', label: 'l', baseTaskKind: 'wt1', submissionMode: 'm' }]],
  setMasterTaskLifecycle: [[{ masterTaskId: 'm' }]],
  uploadCurriculumImage: [[png(), 'cur-1'], [null, 'cur-1']],
  listStaff: [[]], createStaff: [[{ email: 'e' }]], updateStaff: [[{ accountId: 'a' }]], resetStaffPassword: [['a', 'p']], deleteStaff: [['a']],
  updateOwnPassword: [['p']],
  signOut: [[]],
};

async function record(method, args, fault) {
  log = []; ran = 0; mode = null; uuid = 0; realtimeHandler = null;
  const bridge = await createIpuAuthBridge();
  // Bài có ảnh dán thẳng: cần nạp dữ liệu trước rồi giả lập phần tử HTML.
  if (/InlineTaskImages/.test(method)) {
    const original = row().title;
    const from = fakeClient.from;
    fakeClient.from = table => (table === 'class_tasks' ? { select: () => Promise.resolve({ data: [{ id: 'x1', updated_at: '1', title: original, prompt_image_path: 'data:image/png;base64,AA' }], error: null }) } : from(table));
    await bridge.loadDomainData(account(['teacher']));
    fakeClient.from = from;
  }
  log = []; ran = 0; mode = fault;
  let outcome;
  try {
    let value = await bridge[method](...args);
    if (method === 'subscribeDomainChanges') {
      for (const payload of [{ table: 'classes' }, { table: 'submissions', eventType: 'INSERT', new: { status: 'missing' } }]) realtimeHandler(payload);
      value();
    }
    outcome = { ok: clean(value) };
  } catch (error) { outcome = { thrown: error.message }; }
  return { record: { calls: log, outcome }, ran };
}

test('Supabase calls and results match the recorded behaviour', async t => {
  const bridge = await (async () => { log = []; ran = 0; return createIpuAuthBridge(); })();
  assert.deepEqual(Object.keys(bridge).filter(key => key !== 'enabled').sort(), Object.keys(CASES).sort(), 'mỗi phương thức của cầu nối phải có trong CASES');
  const full = {};
  for (const [method, variants] of Object.entries(CASES)) for (const [v, args] of variants.entries()) {
    const base = await record(method, args, null);
    full[`${method}#${v}`] = base.record;
    for (let at = 0; at < base.ran; at += 1) for (const kind of ['error', 'empty']) full[`${method}#${v} ${kind}@${at}`] = (await record(method, args, { at, kind })).record;
  }
  await rm(temp, { recursive: true, force: true });
  if (process.env.DUMP_CALLS) await writeFile(process.env.DUMP_CALLS, JSON.stringify(full, null, 1));
  const hashes = Object.fromEntries(Object.entries(full).map(([key, value]) => [key, createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)]));
  if (process.env.UPDATE_CALLS) await writeFile(GOLDEN, JSON.stringify(hashes, null, 1) + '\n');
  const golden = JSON.parse(await readFile(GOLDEN, 'utf8'));
  const different = [...new Set([...Object.keys(golden), ...Object.keys(hashes)])].filter(key => golden[key] !== hashes[key]);
  t.diagnostic(`${Object.keys(hashes).length} kịch bản`);
  assert.deepEqual(different, []);
});

test('only data-gateway.js talks to the Supabase library', async () => {
  for (const name of (await readdir(SRC)).filter(file => file.endsWith('.js') && file !== 'data-gateway.js')) {
    const text = await readFile(join(SRC, name), 'utf8');
    assert.doesNotMatch(text, /\bclient\s*\.\s*(from|rpc|storage|channel|removeChannel|auth|functions)\b|supabase-js|\/functions\/v1\//, name);
  }
});
