/*
 * IPU production auth adapter.
 *
 * This module intentionally contains no URL/key. The publishable Supabase
 * key can be delivered at runtime later; service-role keys never belong in a
 * browser bundle. The current public demo still uses its Master Builder data
 * until the real account rollout is switched on.
 */

const STUDENT_LOGIN_DOMAIN = 'login.ipu.vn';

export function normaliseLoginIdentifier(value) {
  const identifier = String(value || '').trim().toLowerCase();
  if (/^hv-[a-z0-9-]+$/i.test(identifier)) return `${identifier}@${STUDENT_LOGIN_DOMAIN}`;
  if (identifier && !identifier.includes('@') && !isStudentPhoneIdentifier(identifier)) return `${identifier}@ipu.vn`;
  return identifier;
}

export function normaliseStudentPhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0084')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  return digits;
}

// True when PostgREST says an RPC does not exist (migration not applied yet):
// PGRST202 = function not found in the schema cache; 42883 = undefined_function.
export function isMissingDatabaseFunction(error) {
  return Boolean(error) && (error.code === 'PGRST202' || error.code === '42883');
}

export function isStudentPhoneIdentifier(value) {
  const digits = normaliseStudentPhone(value);
  return digits.length >= 9 && digits.length <= 12 && !/^hv-/i.test(String(value || '').trim());
}

// Incremental reader for large, rarely-changing tables (class_tasks,
// curriculum_tasks). The first read downloads every row. Later reads download
// only a light index (id + updated_at) and then fetch just the rows that are
// new or changed, so an automatic refresh no longer re-downloads every task's
// long instruction HTML. Rows that disappeared from the index (deleted, or no
// longer visible under RLS) are dropped from the cache. The returned rows are
// complete `select('*')` rows, exactly the shape the full read returned.
// Changes this tab has just written and already applied locally. Their
// Realtime echo must not trigger a full domain reload (egress), so they are
// ignored for a short while. Other tabs still receive and apply them.
const ownRecentWrites = new Map();
export function rememberOwnWrite(table, key, ttlMs = 60000) { if (key) ownRecentWrites.set(`${table}:${key}`, Date.now() + ttlMs); }
export function isOwnRecentWrite(payload, now = Date.now()) {
  const table = payload?.table; if (!table) return false;
  const keys = [payload.new?.submission_version_id, payload.old?.submission_version_id].filter(Boolean);
  return keys.some(key => { const at = ownRecentWrites.get(`${table}:${key}`); if (!at) return false; if (at < now) { ownRecentWrites.delete(`${table}:${key}`); return false; } return true; });
}

export function isDraftAutosaveEvent(payload, now = Date.now()) {
  if (payload?.table !== 'submissions') return false;
  const row = payload.new || {};
  if (payload.eventType === 'INSERT') return row.status === 'missing' && !row.submitted_at;
  if (payload.eventType !== 'UPDATE' || !row.last_edited_at) return false;
  const edited = Date.parse(row.last_edited_at);
  if (!Number.isFinite(edited) || Math.abs(now - edited) > 60000) return false;
  return row.submitted_at !== row.last_edited_at && row.self_completed_at !== row.last_edited_at;
}

// Supabase caps every response at the project's "Max rows" (1000 for IPU).
// A table that grows past it used to come back silently truncated, so staff
// saw missing classes, tasks and submissions. Small tables are read exactly as
// before (one request); only a capped result is re-read in stable pages.
export const SERVER_ROW_CAP = 1000;
export async function selectAllPages(client, table, columns = '*', { pageSize = SERVER_ROW_CAP, orderBy = 'id', filter = query => query } = {}) {
  const first = await filter(client.from(table).select(columns));
  if (first.error) return { data: null, error: first.error };
  const rows = first.data || [];
  if (rows.length < pageSize) return { data: rows, error: null };
  const all = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await filter(client.from(table).select(columns)).order(orderBy, { ascending: true }).range(from, from + pageSize - 1);
    if (error) {
      console.warn(`[IPU] ${table}: vượt ${pageSize} dòng nhưng không đọc theo trang được (${error.message}).`);
      return { data: rows, error: null };
    }
    all.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return { data: all, error: null };
}

// Task tables are kept on the device between visits (IndexedDB), per account,
// so a returning user downloads only the light id/updated_at index plus the
// rows that changed (Thầy duyệt 2026-12-05). They hold task prompts only, never
// submissions or personal data, and are wiped on sign-out.
const DEVICE_CACHE_DB = 'ipu-task-cache';
const openDeviceCache = () => new Promise(resolve => {
  try {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const request = indexedDB.open(DEVICE_CACHE_DB, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('tables'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  } catch { resolve(null); }
});
export async function loadDeviceTaskCache(accountId) {
  if (!accountId) return null;
  const db = await openDeviceCache(); if (!db) return null;
  return new Promise(resolve => {
    try {
      const request = db.transaction('tables', 'readonly').objectStore('tables').get(accountId);
      request.onsuccess = () => { db.close(); resolve(request.result || null); };
      request.onerror = () => { db.close(); resolve(null); };
    } catch { db.close(); resolve(null); }
  });
}
export async function saveDeviceTaskCache(accountId, value) {
  if (!accountId) return;
  const db = await openDeviceCache(); if (!db) return;
  await new Promise(resolve => {
    try {
      const tx = db.transaction('tables', 'readwrite');
      tx.objectStore('tables').put(value, accountId);
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); resolve(); };
    } catch { db.close(); resolve(); }
  });
}
export async function clearDeviceTaskCache() {
  try {
    if (typeof indexedDB === 'undefined') return;
    await new Promise(resolve => { const request = indexedDB.deleteDatabase(DEVICE_CACHE_DB); request.onsuccess = request.onerror = request.onblocked = () => resolve(); });
  } catch { /* nothing cached */ }
}
const cacheSignature = cache => [...cache.values()].map(row => `${row.id}:${row.updated_at}`).sort().join('|');

export async function readRowsIncrementally(client, table, cache, { fetchBatchSize = 50, filter = query => query } = {}) {
  const readAll = async () => {
    const { data, error } = await selectAllPages(client, table, '*', { filter });
    if (error) throw new Error(error.message || `Không tải được ${table}`);
    return data || [];
  };
  const remember = rows => {
    cache.clear();
    rows.forEach(row => { if (row?.id != null) cache.set(row.id, row); });
    return rows;
  };
  // Without a usable cache (first load, or rows without id/updated_at) fall
  // back to the original full read.
  if (!cache.size) return remember(await readAll());
  const { data: index, error: indexError } = await selectAllPages(client, table, 'id,updated_at', { filter });
  if (indexError || !Array.isArray(index) || index.some(item => item?.id == null || item.updated_at == null)) {
    return remember(await readAll());
  }
  const stale = index
    .filter(item => !cache.has(item.id) || cache.get(item.id)?.updated_at !== item.updated_at)
    .map(item => item.id);
  const fetched = new Map();
  for (let offset = 0; offset < stale.length; offset += fetchBatchSize) {
    const batch = stale.slice(offset, offset + fetchBatchSize);
    const { data, error } = await client.from(table).select('*').in('id', batch);
    if (error) return remember(await readAll());
    (data || []).forEach(row => fetched.set(row.id, row));
  }
  const liveIds = new Set(index.map(item => item.id));
  for (const id of [...cache.keys()]) if (!liveIds.has(id)) cache.delete(id);
  fetched.forEach((row, id) => cache.set(id, row));
  // A row deleted between the index and the detail read is simply absent.
  return index.map(item => cache.get(item.id)).filter(Boolean);
}

export async function createSignedUrlMap(storage, bucket, paths, expiresIn = 3600, cache = null) {
  const uniquePaths = [...new Set((paths || []).filter(path => typeof path === 'string' && path.trim()))];
  const signedUrls = new Map();
  const now = Date.now();
  if (cache) {
    for (const [key, entry] of cache) if (!entry || entry.expiresAt <= now) cache.delete(key);
    uniquePaths.forEach(path => {
      const entry = cache.get(`${bucket}:${path}`);
      if (entry) signedUrls.set(path, entry.url);
    });
  }
  const missingPaths = uniquePaths.filter(path => !signedUrls.has(path));
  const batchSize = 100;
  for (let offset = 0; offset < missingPaths.length; offset += batchSize) {
    const batch = missingPaths.slice(offset, offset + batchSize);
    const remember = (path, url) => {
      signedUrls.set(path, url || null);
      if (url && cache) cache.set(`${bucket}:${path}`, { url, expiresAt: now + Math.max(60, expiresIn - 60) * 1000 });
    };
    try {
      const { data, error } = await storage.from(bucket).createSignedUrls(batch, expiresIn);
      if (error) throw error;
      (data || []).forEach(item => {
        if (item?.path) remember(item.path, item.signedUrl);
      });
    } catch {
      // Preserve the old per-file behavior if a batch is rejected by a
      // Storage deployment that does not support bulk signing consistently.
      const fallback = await Promise.all(batch.map(async path => {
        try {
          const { data } = await storage.from(bucket).createSignedUrl(path, expiresIn);
          return [path, data?.signedUrl || null];
        } catch {
          return [path, null];
        }
      }));
      fallback.forEach(([path, url]) => remember(path, url));
    }
  }
  return signedUrls;
}

export function roleHome(role) {
  return ({
    student: 'dashboard',
    teacher: 'queue',
    academic: 'curricula',
    advisor: 'advisor-dashboard',
    superintendent: 'executive-staff',
  })[role] || 'login';
}

export async function createSupabaseAuthClient(config) {
  if (!config?.url || !config?.publishableKey) {
    throw new Error('IPU authentication has not been enabled for this environment.');
  }
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  // Keep normal sign-ins scoped to this browser tab. Only store a refreshable
  // Supabase session persistently when the user explicitly chooses Remember me.
  const authStorage = {
    async getItem(key) {
      const preference = window.localStorage.getItem('ipu-remember-login');
      if (preference === 'true') return window.localStorage.getItem(key);
      if (preference === 'false') return window.sessionStorage.getItem(key);
      const sessionValue = window.sessionStorage.getItem(key);
      if (sessionValue !== null) return sessionValue;
      // Migrate sessions from the app's previous localStorage behavior into
      // the safer tab-scoped store without interrupting an existing login.
      const legacyValue = window.localStorage.getItem(key);
      if (legacyValue !== null) {
        window.sessionStorage.setItem(key, legacyValue);
        window.localStorage.removeItem(key);
      }
      return legacyValue;
    },
    async setItem(key, value) {
      const remember = window.localStorage.getItem('ipu-remember-login') === 'true';
      const destination = remember ? window.localStorage : window.sessionStorage;
      const previous = remember ? window.sessionStorage : window.localStorage;
      destination.setItem(key, value);
      previous.removeItem(key);
    },
    async removeItem(key) {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    },
  };
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, storage: authStorage, autoRefreshToken: true, detectSessionInUrl: true },
  });
}

export async function signInIpu(client, identifier, password, config) {
  if (isStudentPhoneIdentifier(identifier)) {
    const response = await fetch(`${config.url}/functions/v1/ipu-student-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
      },
      body: JSON.stringify({ action: 'signIn', identity: String(identifier).trim(), password }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.access_token || !result.refresh_token) {
      return { data: { user: null }, error: new Error(result.error || 'Thông tin đăng nhập chưa đúng.') };
    }
    const { data, error } = await client.auth.setSession({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
    });
    return { data, error };
  }
  return client.auth.signInWithPassword({
    email: normaliseLoginIdentifier(identifier),
    password,
  });
}

function loginErrorMessage(error) {
  const code = String(error?.code || '').toLowerCase();
  const name = String(error?.name || '');
  const message = String(error?.message || '').toLowerCase();
  const status = Number(error?.status || 0);
  if (status === 429 || /rate.?limit|too many requests/.test(message)) {
    return 'Bạn đã thử đăng nhập nhiều lần. Vui lòng đợi một lúc rồi thử lại.';
  }
  if (name === 'AuthRetryableFetchError' || status >= 500 || /failed to fetch|network|timed? ?out|connection refused/.test(message)) {
    return 'Máy chủ đăng nhập IPU đang tạm thời không phản hồi. Tài khoản của bạn không bị thay đổi; vui lòng thử lại sau.';
  }
  if (/invalid api key|api key.*invalid|project.*paused|project not found/.test(message)) {
    return 'Kết nối tới dịch vụ đăng nhập IPU đang gặp sự cố. Quản trị viên cần kiểm tra cấu hình Supabase.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/.test(message)) {
    return 'Tài khoản IPU chưa được xác nhận. Vui lòng liên hệ quản trị viên.';
  }
  if (code === 'invalid_credentials' || /invalid login credentials/.test(message)) {
    return 'Thông tin đăng nhập chưa đúng. Nếu bạn chắc chắn thông tin này đúng, quản trị viên cần kiểm tra tài khoản trên dự án IPU.';
  }
  return 'IPU chưa xác thực được tài khoản. Nếu thông tin đăng nhập của bạn vẫn đúng, quản trị viên cần kiểm tra kết nối Supabase và tài khoản Auth.';
}

export async function createIpuAuthBridge() {
  try {
    // auth-config.json is written by the GitHub Pages workflow (.github/workflows/pages.yml).
    const response = await fetch(new URL('auth-config.json', document.baseURI), { cache: 'no-store' }).catch(() => null);
    if (!response?.ok || !/json/i.test(response.headers.get('content-type') || '')) return { enabled: false, initializationError: new Error('Không kết nối được dịch vụ đăng nhập IPU. Vui lòng thử lại sau.') };
    const config = await response.json();
    if (!config.enabled) {
      if (config.authRequested && !config.configured) {
        return { enabled: false, initializationError: new Error('Cấu hình đăng nhập IPU chưa đầy đủ. Quản trị viên cần kiểm tra kết nối Supabase.') };
      }
      return { enabled: false };
    }
    const client = await createSupabaseAuthClient(config);
    const signedStorageUrlCache = new Map();
    // Raw rows of the two large task tables, kept per signed-in account so a
    // later automatic refresh only downloads tasks that actually changed.
    let taskRowCacheOwner = null;
    let deviceCacheSignature = '';
    const taskRowCaches = { class_tasks: new Map(), curriculum_tasks: new Map() };
    const accountForUser = async (user) => {
      if (!user) return null;
      const { data: account, error: accountError } = await client
        .from('accounts')
        .select('display_name, active, account_roles(role)')
        .eq('id', user.id)
        .single();
      const roles = [...new Set((account?.account_roles || []).map(item => item.role).filter(Boolean))];
      const role = roles[0];
      if (accountError || !account?.active || !role) return null;
      return { role, roles, name: account.display_name, id: user.id, email: user.email };
    };
    const adminApi = async (options = {}) => {
      const { data: { session } } = await client.auth.getSession();
      if (!session?.access_token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const response = await fetch(`${config.url}/functions/v1/ipu-admin-staff`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          apikey: config.publishableKey,
          Authorization: `Bearer ${session.access_token}`,
          ...(options.headers || {}),
        },
      }).catch(() => {
        // fetch only rejects when no readable response arrives: offline, or the Edge
        // Function's allowed origin does not include this site (CORS).
        throw new Error('Không kết nối được tới máy chủ quản lý tài khoản. Hãy kiểm tra mạng; nếu mạng vẫn ổn, Edge Function ipu-admin-staff có thể chưa cho phép địa chỉ web này.');
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Không thể cập nhật tài khoản.');
      return body;
    };
    const studentDriveApi = async (payload = {}) => {
      const { data: { session } } = await client.auth.getSession();
      if (!session?.access_token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const response = await fetch(`${config.url}/functions/v1/ipu-google-drive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: config.publishableKey, Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Không thể kết nối Google Drive.');
      return body;
    };
    // Student Auth credentials are provisioned only by an Edge Function that
    // holds the server-side service-role key.  The browser keeps using the
    // signed-in staff session and never writes to auth.users directly.
    const studentLoginApi = async ({ studentId, password = '123456', rebuild = false }) => {
      const { data: { session } } = await client.auth.getSession();
      if (!session?.access_token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const response = await fetch(`${config.url}/functions/v1/ipu-student-login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: config.publishableKey,
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ studentId, password, rebuild }),
      });
      const rawBody = await response.text();
      let body = {};
      try { body = rawBody ? JSON.parse(rawBody) : {}; } catch { body = {}; }
      if (!response.ok) {
        // Keep the actual server reason visible to authorised staff. This is
        // particularly important for provisioning because a missing Edge
        // secret, RLS denial, or duplicate Auth email require different fixes.
        const reason = body.error || body.message || rawBody || 'Không thể đồng bộ đăng nhập học viên.';
        throw new Error(`Không thể đồng bộ đăng nhập học viên (${response.status}): ${reason}`);
      }
      return body;
    };
    const domainSnapshot = async ({ account = null } = {}) => {
      // Every query remains subject to the RLS policies installed in Supabase.
      // A learner receives only their own related rows; staff receive rows for
      // the classes their account is authorised to access.
      const read = async (table, columns = '*') => {
        const { data, error } = await selectAllPages(client, table, columns);
        // Some roles intentionally cannot read CRM data. Returning an empty
        // collection is safer than letting that optional view break the app.
        return error ? [] : (data || []);
      };
      // Curriculum rows are required to render the Academic workspace. Do not
      // turn a network, paused-project, or permission error into an apparently
      // successful empty curriculum snapshot; that used to fail later as a
      // null.tasks startup crash with no useful diagnosis.
      const readCurriculumData = async table => {
        const { data, error } = await selectAllPages(client, table, '*');
        if (error) throw new Error(`Không tải được dữ liệu giáo án (${table}): ${error.message}`);
        return data || [];
      };
      // Supabase is the only business-data source.  Do not defer selected
      // tables and temporarily render an older/incomplete browser snapshot:
      // every signed-in screen starts from one complete, permission-scoped
      // read of the current domain.
      // Task tables are the heaviest reads. Reset the cache whenever a
      // different account signs in on this page.
      if (taskRowCacheOwner !== (account?.id || null)) {
        taskRowCacheOwner = account?.id || null;
        Object.values(taskRowCaches).forEach(map => map.clear());
        deviceCacheSignature = '';
        // First read on this page: start from the copy kept on this device.
        const stored = await loadDeviceTaskCache(account?.id);
        if (stored && stored.version === 1) {
          for (const table of Object.keys(taskRowCaches)) (stored[table] || []).forEach(row => { if (row?.id != null) taskRowCaches[table].set(row.id, row); });
          deviceCacheSignature = Object.keys(taskRowCaches).map(table => cacheSignature(taskRowCaches[table])).join('#');
        }
      }
      // A learner only needs the master tasks of the curriculum version their
      // own classes use, not every version of every course (Thầy duyệt 2026-12-05).
      const learnerOnly = Array.isArray(account?.roles) && account.roles.length > 0 && account.roles.every(role => role === 'student');
      const classesRead = read('classes');
      const readCurriculumTasks = async () => {
        let filter;
        if (learnerOnly) {
          const revisionIds = [...new Set((await classesRead).map(row => row.curriculum_revision_id).filter(Boolean))];
          if (!revisionIds.length) return [];
          filter = query => query.in('revision_id', revisionIds);
        }
        return readRowsIncrementally(client, 'curriculum_tasks', taskRowCaches.curriculum_tasks, { filter })
          .catch(error => { throw new Error(`Không tải được dữ liệu giáo án (curriculum_tasks): ${error.message}`); });
      };
      // Same fail-soft behaviour as read(): a permission/network error yields
      // an empty collection rather than breaking the whole snapshot.
      const readClassTasks = () => readRowsIncrementally(client, 'class_tasks', taskRowCaches.class_tasks).catch(() => []);
      const readDeferred = (table, columns = '*') => read(table, columns);
      const [curricula, revisions, sessions, curriculumTasks, classes, enrollments, students, classTasks, submissions, versions, feedback, feedbackComments, focusCriteria, scores, realExams, calendar, crm, feePayments, folders, documents, shares, certificates, deadlineRules, examPlans, handoverNotes, studentClassHistory, teacherClassHistory, examAssignments, examPapers, certificatePreferences, taskTypes, feedbackTemplates, feedbackDrafts, speakingFeedbackAudio, externalSubmissionReviews, classTaskProgressOverrides] = await Promise.all([
        readCurriculumData('curricula'), readCurriculumData('curriculum_revisions'), readCurriculumData('curriculum_sessions'), readCurriculumTasks(),
        classesRead, read('enrollments'), read('students'), readClassTasks(), read('submissions'),
        read('submission_versions'), read('feedback'), read('feedback_comments'), read('feedback_focus_criteria'),
        readDeferred('course_scores'), readDeferred('real_exam_attempts'), read('class_calendar_entries'), readDeferred('student_crm'),
        readDeferred('fee_payments'), readDeferred('teacher_document_folders'), readDeferred('teacher_documents'), read('class_resource_shares'),
        readDeferred('certificate_templates'), read('curriculum_deadline_rules'), readDeferred('student_exam_plans'), readDeferred('teacher_student_handover_notes'),
        readDeferred('student_class_history'), readDeferred('teacher_class_history'), readDeferred('exam_assignments'), readDeferred('exam_papers'), readDeferred('student_certificate_preferences'), readDeferred('task_type_catalog'), readDeferred('teacher_feedback_templates'), readDeferred('teacher_feedback_drafts'), readDeferred('speaking_feedback_audio'), read('external_submission_reviews'), read('class_task_progress_overrides'),
      ]);
      // Keep the task tables on this device for the next visit (only when they changed).
      if (account?.id) {
        const signature = Object.keys(taskRowCaches).map(table => cacheSignature(taskRowCaches[table])).join('#');
        if (signature !== deviceCacheSignature) {
          deviceCacheSignature = signature;
          saveDeviceTaskCache(account.id, { version: 1, savedAt: Date.now(), ...Object.fromEntries(Object.entries(taskRowCaches).map(([table, map]) => [table, [...map.values()]])) });
        }
      }
      // Sign each bucket's assets in batches. The earlier implementation
      // issued one Storage request per image/file, which made login latency
      // grow with the entire submission history rather than with the number
      // of buckets. Keep the same paths and signed-URL lifetime.
      const storagePath = (value, bucket) => {
        if (!value || typeof value !== 'string' || value.startsWith('data:')) return '';
        const escapedBucket = bucket.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = value.match(new RegExp(`/storage/v1/object/(?:public|sign)/${escapedBucket}/(.+?)(?:\\?|$)`));
        if (!match) return /^https?:\/\//i.test(value) ? '' : value;
        try { return decodeURIComponent(match[1]); } catch { return match[1]; }
      };
      const inlineImagePaths = html => {
        if (!html || !String(html).includes('data-ipu-storage-path')) return [];
        const holder = document.createElement('div');
        holder.innerHTML = String(html);
        return [...holder.querySelectorAll('img[data-ipu-storage-path]')]
          .map(image => image.getAttribute('data-ipu-storage-path')).filter(Boolean);
      };
      const pathsByBucket = {
        'ipu-speaking-feedback': speakingFeedbackAudio.map(item => item.storage_path),
        'ipu-teacher-documents': documents.map(item => item.storage_path),
        'ipu-curriculum-assets': [
          ...[...curriculumTasks, ...classTasks].map(task => storagePath(task?.prompt_image_path, 'ipu-curriculum-assets')),
          ...[...curriculumTasks, ...classTasks].flatMap(task => [task?.instructions_html, task?.task_data?.templateHtml, task?.task_data?.promptHtml, task?.task_data?.questionHtml].flatMap(inlineImagePaths)),
        ],
        'ipu-student-extra': [
          ...versions.flatMap(version => Array.isArray(version.metadata?.imagePaths) ? version.metadata.imagePaths : []),
          ...submissions.flatMap(submission => inlineImagePaths(submission.draft_content_html)),
          ...versions.flatMap(version => inlineImagePaths(version.content_html)),
          ...feedback.flatMap(item => inlineImagePaths(item.content_html)),
        ],
        'ipu-certificate-templates': certificates.flatMap(template => [template.front_storage_path, template.back_storage_path]),
      };
      const signedUrlsByBucket = Object.fromEntries(await Promise.all(Object.entries(pathsByBucket).map(async ([bucket, paths]) => [
        bucket, await createSignedUrlMap(client.storage, bucket, paths, 3600, signedStorageUrlCache),
      ])));
      const signedSpeakingFeedbackAudio = speakingFeedbackAudio.map(item => ({
        ...item, signed_url: signedUrlsByBucket['ipu-speaking-feedback'].get(item.storage_path) || null,
      }));
      const signedDocuments = documents.map(document => ({
        ...document, signed_url: signedUrlsByBucket['ipu-teacher-documents'].get(document.storage_path) || null,
      }));
      // Convert legacy public bucket URLs back to durable object paths and
      // provide a signed URL with the same public URL fallback as before.
      const signTaskImage = task => {
        let path = storagePath(task?.prompt_image_path, 'ipu-curriculum-assets');
        if (!path) return task;
        const publicUrl = client.storage.from('ipu-curriculum-assets').getPublicUrl(path).data?.publicUrl || null;
        return { ...task, prompt_image_path: path, prompt_image_signed_url: signedUrlsByBucket['ipu-curriculum-assets'].get(path) || publicUrl };
      };
      const signedVersions = versions.map(version => {
        const paths = Array.isArray(version.metadata?.imagePaths) ? version.metadata.imagePaths : [];
        return { ...version, signed_extra_images: paths.map(path => ({ path, url: signedUrlsByBucket['ipu-student-extra'].get(path) || null })) };
      });
      // Inline images in Writing content are stored as private Storage objects.
      // Keep only the durable object path in the HTML and refresh each signed
      // URL whenever domain data is loaded, so saved essays remain viewable.
      const signInlineImages = async (html, bucket = 'ipu-student-extra') => {
        if (!html || !String(html).includes('data-ipu-storage-path')) return html || '';
        const holder = document.createElement('div');
        holder.innerHTML = String(html);
        const images = [...holder.querySelectorAll('img[data-ipu-storage-path]')];
        const paths = [...new Set(images.map(image => image.getAttribute('data-ipu-storage-path')).filter(Boolean))];
        images.forEach(image => {
          const url = signedUrlsByBucket[bucket]?.get(image.getAttribute('data-ipu-storage-path'));
          if (url) image.setAttribute('src', url);
        });
        return holder.innerHTML;
      };
      const signTaskInlineImages = async task => {
        const taskData = { ...(task?.task_data || {}) };
        for (const key of ['templateHtml', 'promptHtml', 'questionHtml', 'instructions']) {
          if (typeof taskData[key] === 'string') taskData[key] = await signInlineImages(taskData[key], 'ipu-curriculum-assets');
        }
        return { ...task, instructions_html: await signInlineImages(task?.instructions_html, 'ipu-curriculum-assets'), task_data: taskData };
      };
      const [signedCurriculumTasks, signedClassTasks] = await Promise.all([
        Promise.all(curriculumTasks.map(async task => signTaskImage(await signTaskInlineImages(task)))),
        Promise.all(classTasks.map(async task => signTaskImage(await signTaskInlineImages(task)))),
      ]);
      const signedSubmissions = await Promise.all(submissions.map(async submission => ({
        ...submission,
        draft_content_html: await signInlineImages(submission.draft_content_html),
      })));
      const signedInlineVersions = await Promise.all(signedVersions.map(async version => ({
        ...version,
        content_html: await signInlineImages(version.content_html),
      })));
      const signedFeedback = await Promise.all(feedback.map(async item => ({
        ...item,
        content_html: await signInlineImages(item.content_html),
      })));
      const signedCertificates = certificates.map(template => ({
        ...template,
        front_signed_url: signedUrlsByBucket['ipu-certificate-templates'].get(template.front_storage_path) || null,
        back_signed_url: signedUrlsByBucket['ipu-certificate-templates'].get(template.back_storage_path) || null,
      }));
      return { curricula, revisions, sessions, curriculumTasks:signedCurriculumTasks, classes, enrollments, students, classTasks:signedClassTasks, submissions:signedSubmissions, versions:signedInlineVersions, feedback:signedFeedback, feedbackComments, focusCriteria, scores, realExams, calendar, crm, feePayments, folders, documents:signedDocuments, shares, certificates:signedCertificates, deadlineRules, examPlans, handoverNotes, studentClassHistory, teacherClassHistory, examAssignments, examPapers, certificatePreferences, taskTypes, feedbackTemplates, feedbackDrafts, speakingFeedbackAudio:signedSpeakingFeedbackAudio, externalSubmissionReviews, classTaskProgressOverrides };
    };
    // Cache the learner's student id per signed-in user: autosave runs every
    // 15 s and previously asked the Auth server and the students table each time.
    let ownStudentIdCache = { userId: null, studentId: null };
    const ownStudentId = async () => {
      const { data: { session } } = await client.auth.getSession();
      const sessionUserId = session?.user?.id || null;
      if (sessionUserId && ownStudentIdCache.userId === sessionUserId && ownStudentIdCache.studentId) return ownStudentIdCache.studentId;
      const studentId = await resolveOwnStudentId();
      if (sessionUserId) ownStudentIdCache = { userId: sessionUserId, studentId };
      return studentId;
    };
    const resolveOwnStudentId = async () => {
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      // Legacy imports can have more than one student profile linked to the
      // same Auth account.  Resolve deterministically instead of relying on
      // PostgREST's single-row coercion, which rejects that old data shape.
      const { data, error } = await client.from('students').select('student_id')
        .eq('account_id', user.id).order('student_id', { ascending: true }).limit(1);
      if (error || !data?.[0]?.student_id) throw new Error('Tài khoản này chưa được liên kết với hồ sơ Học viên.');
      return data[0].student_id;
    };
    // Some curricula were created before versioning became mandatory.  This
    // resolver gives those curricula a first, usable revision on the first
    // real authoring action.  All curriculum-writing flows use it so an asset
    // upload can never succeed while the subsequent save is blocked merely
    // because the old curriculum had no revision row yet.
    const ensureCurriculumRevision = async ({ curriculumId, sessionCount = null }) => {
      if (!curriculumId) throw new Error('Không xác định được giáo án cần cập nhật.');
      const { data: revisions, error: revisionError } = await client
        .from('curriculum_revisions')
        .select('id, version_label, status, created_at')
        .eq('curriculum_id', curriculumId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (revisionError) throw new Error(revisionError.message || 'Không thể xác định phiên bản giáo án.');
      if (revisions?.[0]) return revisions[0];

      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      const { data: curriculum, error: curriculumError } = await client
        .from('curricula')
        .select('session_count')
        .eq('curriculum_id', curriculumId)
        .single();
      if (curriculumError || !curriculum) throw new Error(curriculumError?.message || 'Không tìm thấy giáo án cần lưu.');

      const { data: createdRevision, error: createRevisionError } = await client
        .from('curriculum_revisions')
        .insert({
          curriculum_id: curriculumId,
          version_label: '1.0',
          status: 'published',
          change_note: 'Khởi tạo phiên bản đầu tiên khi cập nhật từ IPU',
          created_by: user.id,
          published_at: new Date().toISOString(),
        })
        .select('id, version_label, status, created_at')
        .single();
      if (createRevisionError || !createdRevision) {
        // A second browser can create the same first revision at the same
        // time.  In that benign race, use the revision that now exists.
        const { data: existing } = await client
          .from('curriculum_revisions')
          .select('id, version_label, status, created_at')
          .eq('curriculum_id', curriculumId)
          .order('created_at', { ascending: false })
          .limit(1);
        if (existing?.[0]) return existing[0];
        throw new Error(createRevisionError?.message || 'Không thể khởi tạo phiên bản giáo án.');
      }
      const totalSessions = Number(curriculum.session_count || sessionCount || 0);
      const sessionRows = Array.from({ length: totalSessions }, (_, index) => ({
        revision_id: createdRevision.id,
        session_number: index + 1,
        title: `Buổi ${index + 1}`,
      }));
      if (sessionRows.length) {
        const { error: sessionError } = await client.from('curriculum_sessions').insert(sessionRows);
        if (sessionError) throw new Error(sessionError.message || 'Đã tạo phiên bản nhưng chưa thể tạo các Buổi học.');
      }
      return createdRevision;
    };
    const workspaceFor = async (classTaskId) => {
      const studentId = await ownStudentId();
      const { data, error } = await client.from('submissions')
        // Historical imports can contain duplicate workspaces even though new
        // records are unique by (class_task_id, student_id).  Never let an old
        // duplicate stop a learner from submitting: continue from the most
        // recently edited workspace and preserve its version history.
        // Only the id and version counter are needed here; the old draft HTML
        // is not re-downloaded on every autosave.
        .select('id,latest_version_number,status,last_edited_at').eq('class_task_id', classTaskId).eq('student_id', studentId)
        .order('last_edited_at', { ascending: false }).limit(1);
      if (error) throw new Error(error.message || 'Không thể đọc bài làm hiện có.');
      return { studentId, submission: data?.[0] || null };
    };
    return {
      enabled: true,
      studentDriveApi,
      async signIn(identifier, password) {
        const { data, error } = await signInIpu(client, identifier, password, config);
        if (error || !data?.user) throw new Error(loginErrorMessage(error));
        const account = await accountForUser(data.user);
        if (!account) {
          await client.auth.signOut();
          throw new Error('Tài khoản chưa được IPU cấp quyền truy cập.');
        }
        return account;
      },
      async restoreSession() {
        const { data: { user } } = await client.auth.getUser();
        return accountForUser(user);
      },
      async loadDomainData(account) { return domainSnapshot({ account }); },
      // Learner work is persisted by the immutable pair (student_id,
      // class_task_id).  Display task codes are deliberately never accepted
      // here, so a task in another class cannot overwrite this workspace.
      async saveStudentWorkspace({ classTaskId, mode = 'draft', contentHtml = null, videoUrl = null, linkUrl = null, elapsedSeconds = null, metadata = {}, dueAt = null }) {
        if (!classTaskId || String(classTaskId).includes('::')) throw new Error('Task của lớp chưa được đồng bộ với Supabase.');
        const { studentId, submission: existing } = await workspaceFor(classTaskId);
        const now = new Date().toISOString();
        const isSubmit = mode === 'submit';
        const isSelfComplete = mode === 'self-complete';
        const isLate = Boolean(dueAt && new Date(now) > new Date(dueAt));
        const draftFields = {
          draft_content_html: contentHtml,
          draft_video_url: videoUrl,
          draft_link_url: linkUrl,
          draft_elapsed_seconds: Number.isFinite(elapsedSeconds) ? elapsedSeconds : null,
          draft_metadata: metadata || {},
          last_edited_at: now,
        };
        const base = existing || (() => ({ id: null, latest_version_number: 0 }))();
        let submission = existing;
        if (!submission) {
          const { data, error } = await client.from('submissions').insert({
            class_task_id: classTaskId, student_id: studentId, status: isSubmit || isSelfComplete ? (isLate ? 'late' : 'submitted') : 'missing',
            submitted_at: isSubmit ? now : null, self_completed_at: isSelfComplete ? now : null, ...draftFields,
          }).select().single();
          if (error) throw new Error(error.message || 'Không thể tạo bài làm trên Supabase.');
          submission = data;
        } else {
          const update = { ...draftFields };
          if (isSubmit) Object.assign(update, { status: isLate ? 'late' : 'submitted', submitted_at: now });
          if (isSelfComplete) Object.assign(update, { status: isLate ? 'late' : 'submitted', self_completed_at: now, submitted_at: now });
          const { data, error } = await client.from('submissions').update(update).eq('id', submission.id).select().single();
          if (error) throw new Error(error.message || 'Không thể cập nhật bài làm trên Supabase.');
          submission = data;
        }
        if (isSubmit) {
          const versionNumber = Number(base.latest_version_number || 0) + 1;
          const { data: version, error: versionError } = await client.from('submission_versions').insert({
            submission_id: submission.id, version_number: versionNumber, content_html: contentHtml,
            submitted_video_url: videoUrl, submitted_link_url: linkUrl,
            // `elapsed_seconds` is the canonical field used by the current
            // learner/teacher readers. Keep `duration_seconds` populated for
            // compatibility with older clients and existing reports.
            elapsed_seconds: Number.isFinite(elapsedSeconds) ? elapsedSeconds : null,
            duration_seconds: Number.isFinite(elapsedSeconds) ? elapsedSeconds : null, submitted_at: now,
            metadata: metadata || {},
          }).select().single();
          if (versionError) throw new Error(versionError.message || 'Không thể lưu phiên bản bài nộp.');
          // The workspace timer belongs to the draft currently being written.
          // Once this immutable version is created, start the next version at 0
          // instead of carrying the previous version's duration forward.
          const { data: finalSubmission, error: counterError } = await client.from('submissions')
            .update({ latest_version_number: versionNumber, draft_elapsed_seconds: 0 }).eq('id', submission.id).select().single();
          if (counterError) throw new Error(counterError.message || 'Không thể hoàn tất phiên bản bài nộp.');
          submission = finalSubmission;
          // From IPU 57 the database decides on time vs late; trust its answer when present.
          return { studentId, submission, version, status: ['late', 'submitted'].includes(submission?.status) ? submission.status : (isLate ? 'late' : 'submitted') };
        }
        return { studentId, submission, version: null, status: isSelfComplete ? (['late', 'submitted'].includes(submission?.status) ? submission.status : (isLate ? 'late' : 'submitted')) : 'draft' };
      },
      async createStudentExtraTask({ classId, taskType, title }) {
        if (!classId || !['wt1', 'wt2', 'speaking'].includes(taskType) || !String(title || '').trim()) throw new Error('Thiếu thông tin để tạo bài nộp thêm.');
        const { data, error } = await client.rpc('create_student_extra_task', {
          requested_class_id: classId, requested_task_type: taskType, requested_title: String(title).trim().slice(0, 160),
        });
        if (error) throw new Error(error.message || 'Không thể tạo bài nộp thêm.');
        return data;
      },
      // Creates the extra task, its submission and version 1 in one database
      // transaction (IPU 56), so a failed submit never leaves an empty task in
      // the learner's inbox. Returns null when the database does not have the
      // function yet; the caller then falls back to the older two-step flow.
      async submitStudentExtraWork({ classId, taskType, title, linkUrl = null, videoUrl = null, metadata = {} }) {
        if (!classId || !['wt1', 'wt2', 'speaking'].includes(taskType) || !String(title || '').trim()) throw new Error('Thiếu thông tin để gửi bài nộp thêm.');
        const { data, error } = await client.rpc('submit_student_extra_work', {
          requested_class_id: classId, requested_task_type: taskType, requested_title: String(title).trim().slice(0, 160),
          requested_link_url: linkUrl, requested_video_url: videoUrl, requested_metadata: metadata || {},
        });
        if (isMissingDatabaseFunction(error)) return null;
        if (error) throw new Error(error.message || 'Không thể gửi bài nộp thêm.');
        if (!data?.task?.id || !data?.version?.id) throw new Error('Bài chưa được lưu trên Supabase. Vui lòng thử lại.');
        return data;
      },
      // Asks the ipu-docs-access Edge Function whether a Google Docs link opens
      // for someone who is not signed in to Google. Returns 'open',
      // 'restricted', 'not_found' or 'unknown', or null when the check itself
      // is unavailable (function not deployed, network error): callers then
      // let the learner submit as before.
      async checkGoogleDocAccess(url) {
        try {
          const { data: { session } } = await client.auth.getSession();
          if (!session?.access_token) return null;
          const response = await fetch(`${config.url}/functions/v1/ipu-docs-access`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: config.publishableKey, Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ url }),
          });
          if (!response.ok) return null;
          const body = await response.json().catch(() => ({}));
          return ['open', 'restricted', 'not_found', 'unknown'].includes(body.status) ? body.status : null;
        } catch {
          return null;
        }
      },
      async uploadStudentExtraImage({ file, classId, studentId }) {
        if (!file || !classId || !studentId) throw new Error('Thiếu thông tin ảnh cần tải lên.');
        if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) throw new Error('Chọn ảnh PNG, JPG hoặc WebP nhỏ hơn 12 MB.');
        const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `${classId}/${studentId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await client.storage.from('ipu-student-extra').upload(path, file, { upsert: false, contentType: file.type });
        if (error) throw new Error(error.message || 'Không thể tải ảnh bài làm lên IPU.');
        return path;
      },
      async createSignedStudentExtraImageUrl({ path }) {
        if (!path) throw new Error('Không tìm thấy ảnh cần mở.');
        const { data, error } = await client.storage.from('ipu-student-extra').createSignedUrl(path, 3600);
        if (error || !data?.signedUrl) throw new Error(error?.message || 'Không thể mở ảnh vừa tải lên.');
        return data.signedUrl;
      },
      async lockSubmissionForMarking({ classTaskId, studentId }) {
        if (!classTaskId || !studentId) throw new Error('Thiếu mã bài hoặc mã Học viên.');
        const { data: { user } } = await client.auth.getUser();
        if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        const { data: submission, error: readError } = await client.from('submissions')
          .select('id, locked_at, locked_by').eq('class_task_id', classTaskId).eq('student_id', studentId).maybeSingle();
        if (readError) throw new Error(readError.message || 'Không thể đọc bài nộp.');
        if (!submission) throw new Error('Học viên chưa có bài nộp để chấm.');
        // A submitted Version is immutable by itself.  Teachers no longer
        // lock the whole workspace when marking, so learners can continue
        // drafting and submit a later Version after feedback is published.
        return submission;
      },
      async markExternalSubmissionReviewed({ submissionVersionId }) {
        if (!submissionVersionId) throw new Error('Không tìm thấy phiên bản bài nộp cần đánh dấu.');
        const { data: { user } } = await client.auth.getUser();
        if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        rememberOwnWrite('external_submission_reviews', submissionVersionId);
        const { data, error } = await client.from('external_submission_reviews').upsert({
          submission_version_id: submissionVersionId,
          teacher_account_id: user.id,
          reviewed_at: new Date().toISOString(),
        }, { onConflict: 'submission_version_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu trạng thái đã chấm.');
        return data;
      },
      async clearExternalSubmissionReview({ submissionVersionId }) {
        if (!submissionVersionId) throw new Error('Không tìm thấy phiên bản bài nộp cần cập nhật.');
        rememberOwnWrite('external_submission_reviews', submissionVersionId);
        const { error } = await client.from('external_submission_reviews').delete().eq('submission_version_id', submissionVersionId);
        if (error) throw new Error(error.message || 'Không thể bỏ trạng thái đã chấm.');
      },
      async saveClassTaskProgressOverride({ classTaskId, studentId, submissionStatus, markingStatus }) {
        if (!classTaskId || !studentId) throw new Error('Thiếu task hoặc học viên cần cập nhật.');
        if (submissionStatus != null && !['submitted', 'late', 'missing'].includes(submissionStatus)) throw new Error('Tình trạng nộp bài không hợp lệ.');
        if (markingStatus != null && !['pending', 'marked'].includes(markingStatus)) throw new Error('Tình trạng chấm bài không hợp lệ.');
        const { data: { user } } = await client.auth.getUser();
        if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        const { data, error } = await client.from('class_task_progress_overrides').upsert({
          class_task_id: classTaskId,
          student_id: studentId,
          submission_status: submissionStatus,
          marking_status: markingStatus,
          teacher_account_id: user.id,
          marked_at: markingStatus === 'marked' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'class_task_id,student_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu trạng thái bài tập. Hãy kiểm tra migration SQL 047 đã được chạy chưa.');
        return data;
      },
      async uploadSpeakingFeedbackAudio({ file, onProgress = progress => window.ipuUpdateProgress?.(progress * 0.8) }) {
        const { data:{ user } } = await client.auth.getUser();
        const { data:{ session } } = await client.auth.getSession();
        if (!user||!session?.access_token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        const path = `${user.id}/${crypto.randomUUID()}.webm`;
        const objectPath=path.split('/').map(encodeURIComponent).join('/');
        return new Promise((resolve,reject)=>{
          const request=new XMLHttpRequest();
          request.open('POST',`${config.url.replace(/\/$/,'')}/storage/v1/object/ipu-speaking-feedback/${objectPath}`);
          request.setRequestHeader('apikey',config.publishableKey);
          request.setRequestHeader('Authorization',`Bearer ${session.access_token}`);
          request.setRequestHeader('Content-Type',file.type||'audio/webm');
          request.setRequestHeader('x-upsert','false');
          request.upload.addEventListener('progress',event=>{
            if(event.lengthComputable&&event.total>0)onProgress?.(Math.min(1,event.loaded/event.total));
          });
          request.addEventListener('load',()=>{
            if(request.status>=200&&request.status<300){onProgress?.(1);window.ipuBeginFinalizingProgress?.();resolve(path);return;}
            let payload={};try{payload=JSON.parse(request.responseText||'{}');}catch{}
            reject(new Error(payload.message||payload.error||'Không thể tải audio feedback lên IPU.'));
          });
          request.addEventListener('error',()=>reject(new Error('Mất kết nối khi tải audio feedback lên IPU.')));
          request.addEventListener('abort',()=>reject(new Error('Đã hủy tải audio feedback lên IPU.')));
          request.send(file);
        });
      },
      async saveTeacherFeedbackDraft({ submissionVersionId, contentHtml = '', criteria = [], comments = [] }) {
        const { data: { user } } = await client.auth.getUser();
        if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        const { data, error } = await client.from('teacher_feedback_drafts').upsert({
          submission_version_id: submissionVersionId,
          teacher_account_id: user.id,
          content_html: contentHtml,
          criteria: [...new Set(criteria.filter(Boolean))],
          comments: comments.filter(item => item && (item.text || item.selectedText)).map(item => ({
            text: String(item.text || ''), selectedText: String(item.selectedText || ''),
            selectedTexts: Array.isArray(item.selectedTexts) ? item.selectedTexts.map(value => String(value || '')).filter(Boolean) : [],
            anchorId: String(item.anchorId || ''), highlightColor: item.highlightColor || null,
          })),
        }, { onConflict: 'submission_version_id,teacher_account_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu nháp feedback.');
        return data;
      },
      async deleteTeacherFeedbackDraft({ submissionVersionId }) {
        const { data: { user } } = await client.auth.getUser();
        if (!user) return;
        const { error } = await client.from('teacher_feedback_drafts').delete()
          .eq('submission_version_id', submissionVersionId).eq('teacher_account_id', user.id);
        if (error) throw new Error(error.message || 'Không thể xóa nháp feedback đã xuất bản.');
      },
      async deleteSubmissionVersion({ versionId }) {
        if (!versionId) throw new Error('Không tìm thấy Version bài nộp cần xóa.');
        const { data, error } = await client.rpc('delete_submission_version', { p_version_id:versionId });
        if (error) throw new Error(error.message || 'Không thể xóa Version bài nộp.');
        return data;
      },
      async publishFeedback({ classTaskId, studentId, submissionVersionId = null, contentHtml, criteria = [], comments = [], audioStoragePath = null, audioDurationSeconds = null }) {
        const submission = await this.lockSubmissionForMarking({ classTaskId, studentId });
        const { data: { user } } = await client.auth.getUser();
        let versionQuery = client.from('submission_versions').select('id, version_number, submission_id')
          .eq('submission_id', submission.id);
        if (submissionVersionId) versionQuery = versionQuery.eq('id', submissionVersionId);
        else versionQuery = versionQuery.order('version_number', { ascending: false }).limit(1);
        const { data: selectedVersion, error: versionError } = await versionQuery.maybeSingle();
        if (versionError || !selectedVersion) throw new Error('Không tìm thấy Version bài nộp đã chọn.');
        const { data: feedback, error } = await client.from('feedback').upsert({
          submission_id: submission.id, submission_version_id: selectedVersion.id,
          teacher_account_id: user?.id || null, content_html: contentHtml || '', published_at: new Date().toISOString(),
        }, { onConflict: 'submission_version_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể xuất bản feedback.');
        const criteriaRows = [...new Set(criteria.filter(Boolean))].map(criterion => ({ feedback_id: feedback.id, criterion }));
        const commentRows = comments.filter(item => item?.text?.trim()).map(item => ({
          feedback_id: feedback.id, selected_text: item.selectedText || null, comment_text: item.text.trim(), highlight_color: item.highlightColor || null,
        }));
        const [{ error: removeCriteriaError }, { error: removeCommentsError }] = await Promise.all([
          client.from('feedback_focus_criteria').delete().eq('feedback_id', feedback.id),
          client.from('feedback_comments').delete().eq('feedback_id', feedback.id),
        ]);
        if (removeCriteriaError || removeCommentsError) throw new Error('Không thể thay thế feedback cũ.');
        if (criteriaRows.length) { const { error: criteriaError } = await client.from('feedback_focus_criteria').insert(criteriaRows); if (criteriaError) throw new Error(criteriaError.message || 'Không thể lưu tiêu chí feedback.'); }
        if (commentRows.length) { const { error: commentError } = await client.from('feedback_comments').insert(commentRows); if (commentError) throw new Error(commentError.message || 'Không thể lưu comment feedback.'); }
        if (audioStoragePath) {
          const { error:audioError } = await client.from('speaking_feedback_audio').upsert({ feedback_id:feedback.id, storage_path:audioStoragePath, mime_type:'audio/webm', duration_seconds:audioDurationSeconds }, { onConflict:'feedback_id' });
          if (audioError) throw new Error(audioError.message || 'Không thể gắn audio vào feedback.');
        }
        try { await this.deleteTeacherFeedbackDraft({ submissionVersionId: selectedVersion.id }); }
        catch (draftError) { console.warn('Đã xuất bản feedback nhưng chưa xóa được bản nháp cũ.', draftError); }
        return { feedback, submission, version: selectedVersion, criteria: criteriaRows.map(row => row.criterion), comments: commentRows };
      },
      async updateStudentProfile({ studentId, fullName, email, phone, profileStatus, notableInformation, commitmentText, needsSpecialAttention }) {
        const payload = {
          ...(fullName !== undefined ? { full_name: fullName } : {}),
          ...(email !== undefined ? { email } : {}), ...(phone !== undefined ? { phone } : {}),
          ...(profileStatus !== undefined ? { profile_status: profileStatus } : {}),
          ...(notableInformation !== undefined ? { notable_information: notableInformation } : {}),
          ...(commitmentText !== undefined ? { commitment_text: commitmentText } : {}),
          ...(needsSpecialAttention !== undefined ? { needs_special_attention: needsSpecialAttention } : {}),
        };
        const { data, error } = await client.from('students').update(payload).eq('student_id', studentId).select().single();
        if (error) throw new Error(error.message || 'Không thể cập nhật hồ sơ học viên.');
        return data;
      },
      async updateEnrollment({ classId, studentId, category, status, removalReason = null, removalNote = null }) {
        const payload = { ...(category !== undefined ? { category } : {}), ...(status !== undefined ? { status } : {}), ...(removalReason !== null ? { removal_reason: removalReason } : {}), ...(removalNote !== null ? { removal_note: removalNote } : {}) };
        const { data, error } = await client.from('enrollments').update(payload).eq('class_id', classId).eq('student_id', studentId).select().single();
        if (error) throw new Error(error.message || 'Không thể cập nhật phân loại học viên trong lớp.');
        return data;
      },
      async updateClass({ classId, name, startsOn, scheduleDays, deliveryMode, classShift, learningStatus, status, currentSession, endsOn, teacherAccountId, teacherNameSnapshot, upsellCaredAt, upsellCaredBy }) {
        const payload = { ...(name !== undefined ? { name: name.trim() } : {}), ...(startsOn !== undefined ? { starts_on: startsOn || null } : {}), ...(scheduleDays !== undefined ? { schedule_days: scheduleDays } : {}), ...(deliveryMode !== undefined ? { delivery_mode: deliveryMode || null } : {}), ...(classShift !== undefined ? { class_shift: classShift || null } : {}), ...(learningStatus !== undefined ? { learning_status: learningStatus } : {}), ...(status !== undefined ? { status } : {}), ...(currentSession !== undefined ? { current_session: currentSession } : {}), ...(endsOn !== undefined ? { ends_on: endsOn } : {}), ...(teacherAccountId !== undefined ? { teacher_account_id: teacherAccountId || null } : {}), ...(teacherNameSnapshot !== undefined ? { teacher_name_snapshot: teacherNameSnapshot || null } : {}), ...(upsellCaredAt !== undefined ? { upsell_cared_at: upsellCaredAt || null } : {}), ...(upsellCaredBy !== undefined ? { upsell_cared_by: upsellCaredBy || null } : {}) };
        const { data, error } = await client.from('classes').update(payload).eq('class_id', classId).select().single();
        if (error) throw new Error(error.message || 'Không thể cập nhật tình trạng lớp.');
        return data;
      },
      async listAssignableTeachers() {
        const { data, error } = await client.rpc('list_assignable_teachers');
        if (error) throw new Error(error.message || 'Không thể tải danh sách giáo viên.');
        return data || [];
      },
      async listAssignableAdvisors() {
        const { data, error } = await client.rpc('list_assignable_advisors');
        if (error) throw new Error(error.message || 'Không thể tải danh sách tư vấn viên.');
        return data || [];
      },
      async createClass({ classId, name, curriculumId, revisionId, teacherAccountId = null, advisorAccountId = null, startsOn, scheduleDays = [1, 3, 5] }) {
        const { data, error } = await client.rpc('create_class_from_crm', {
          p_class_id: classId,
          p_name: name,
          p_curriculum_id: curriculumId,
          p_revision_id: revisionId,
          p_teacher_account_id: teacherAccountId || null,
          p_advisor_account_id: advisorAccountId || null,
          p_starts_on: startsOn,
          p_schedule_days: scheduleDays,
        });
        if (error) throw new Error(error.message || 'Không thể tạo lớp mới trên IPU.');
        return Array.isArray(data) ? data[0] : data;
      },
      async createImportClassDraft({ classId, name, curriculumId = null, revisionId = null, teacherAccountId = null, startsOn = null, scheduleDays = null, deliveryMode = null, classShift = null }) {
        const { data, error } = await client.rpc('create_import_class_draft', {
          p_class_id: classId, p_name: name, p_curriculum_id: curriculumId || null,
          p_revision_id: revisionId || null, p_teacher_account_id: teacherAccountId || null,
          p_starts_on: startsOn || null, p_schedule_days: scheduleDays || null,
          p_delivery_mode: deliveryMode || null, p_class_shift: classShift || null,
        });
        if (error) throw new Error(error.message || 'Không thể tạo lớp nháp từ file import.');
        return Array.isArray(data) ? data[0] : data;
      },
      async completeImportClassDraft({ classId, curriculumId, revisionId, startsOn, scheduleDays, teacherAccountId = null, deliveryMode = null, classShift = null }) {
        const { data, error } = await client.rpc('complete_import_class_draft', {
          p_class_id: classId, p_curriculum_id: curriculumId, p_revision_id: revisionId,
          p_starts_on: startsOn, p_schedule_days: scheduleDays,
          p_teacher_account_id: teacherAccountId || null, p_delivery_mode: deliveryMode || null,
          p_class_shift: classShift || null,
        });
        if (error) throw new Error(error.message || 'Không thể hoàn thiện lớp nháp.');
        return Array.isArray(data) ? data[0] : data;
      },
      async applyCurriculumRevisionToClass({ classId, revisionId, note = '' }) {
        const { error } = await client.rpc('apply_curriculum_revision_to_class', {
          target_class_id: classId, target_revision_id: revisionId, rollout_note: note,
        });
        if (error) throw new Error(error.message || 'Không thể áp dụng giáo án cho lớp.');
      },
      async assignCurriculumRevisionToClass({ classId, curriculumId, revisionId, note = '' }) {
        const { error } = await client.rpc('assign_curriculum_revision_to_class', {
          target_class_id: classId,
          target_curriculum_id: curriculumId,
          target_revision_id: revisionId,
          rollout_note: note,
        });
        if (error) throw new Error(error.message || 'Không thể đổi giáo án của lớp.');
      },
      async setCurriculumRevisionStatus({ revisionId, status }) {
        const { data, error } = await client.from('curriculum_revisions')
          .update({ status })
          .eq('id', revisionId)
          .select('id, curriculum_id, version_label, status, change_note, created_at, published_at')
          .single();
        if (error) throw new Error(error.message || 'Không thể cập nhật trạng thái revision.');
        return data;
      },
      async deleteCurriculumRevision({ revisionId }) {
        const { error } = await client.from('curriculum_revisions').delete().eq('id', revisionId);
        if (error) throw new Error(error.message || 'Revision này đang được lớp hoặc dữ liệu lịch sử sử dụng, nên chưa thể xóa.');
      },
      async setCurriculumActive({ curriculumId, active }) {
        const { data, error } = await client.from('curricula')
          .update({ active: Boolean(active) })
          .eq('curriculum_id', curriculumId)
          .select('curriculum_id, active')
          .single();
        if (error) throw new Error(error.message || 'Không thể cập nhật trạng thái giáo án.');
        return data;
      },
      async deleteCurriculum({ curriculumId }) {
        const { error } = await client.from('curricula').delete().eq('curriculum_id', curriculumId);
        if (error) throw new Error(error.message || 'Giáo án đã có lớp sử dụng hoặc dữ liệu lịch sử, nên chưa thể xóa.');
      },
      async createNextCurriculumRevision({ curriculumId, sourceRevisionId, changeNote = '' }) {
        const { data, error } = await client.rpc('create_next_curriculum_revision', {
          target_curriculum_id: curriculumId, source_revision_id: sourceRevisionId, change_note_value: changeNote,
        });
        if (error || !data) throw new Error(error?.message || 'Không thể tạo phiên bản giáo án mới.');
        return data;
      },
      async publishCurriculumVersion({ curriculumId, revisionId, mode, selectedClassIds = [], note = '' }) {
        const { data, error } = await client.rpc('publish_curriculum_version', {
          target_curriculum_id: curriculumId,
          target_revision_id: revisionId,
          publication_mode: mode,
          selected_class_ids: selectedClassIds,
          publication_note: note,
        });
        if (error) throw new Error(error.message || 'Không thể phát hành Version giáo án.');
        return Number(data || 0);
      },
      async saveCurriculumAs({ sourceCurriculumId, sourceRevisionId, curriculumId, name, levelName = '' }) {
        const { data, error } = await client.rpc('save_curriculum_as', {
          source_curriculum_id: sourceCurriculumId,
          source_revision_id: sourceRevisionId,
          new_curriculum_id: curriculumId,
          new_curriculum_name: name,
          new_level_name: levelName || null,
        });
        if (error || !data) throw new Error(error?.message || 'Không thể lưu giáo án mới.');
        return data;
      },
      async getDomainSnapshot() {
        const { data: { user } } = await client.auth.getUser();
        return domainSnapshot({ account: await accountForUser(user) });
      },
      subscribeDomainChanges(onChange) {
        // Realtime is a synchronisation signal only.  The callback always
        // reloads through domainSnapshot, so the interface never trusts the
        // payload of a browser event as its source of truth.
        const channel = client.channel(`ipu-domain-${crypto.randomUUID()}`)
          .on('postgres_changes', { event: '*', schema: 'public' }, payload => {
            // Learner autosaves update `submissions` every 15 s. They do not
            // change anything staff screens show, so they must not make every
            // open staff tab reload. Submits set submitted_at to the same
            // instant as last_edited_at; teacher actions do not touch
            // last_edited_at; both still trigger a refresh.
            if (isDraftAutosaveEvent(payload)) return;
            if (isOwnRecentWrite(payload)) return;
            onChange(payload);
          })
          .subscribe();
        return () => client.removeChannel(channel);
      },
      async ensureCurriculumRevision({ curriculumId, sessionCount }) {
        return ensureCurriculumRevision({ curriculumId, sessionCount });
      },
      async saveCourseScores({ classId, studentId, scores }) {
        const { data: { user } } = await client.auth.getUser();
        const rows = Object.entries(scores).filter(([, score]) => score !== '' && score != null).map(([score_key, score]) => ({ class_id: classId, student_id: studentId, score_key, score: Number(score), updated_by: user?.id || null }));
        if (!rows.length) return [];
        const { data, error } = await client.from('course_scores').upsert(rows, { onConflict: 'class_id,student_id,score_key' }).select();
        if (error) throw new Error(error.message || 'Không thể cập nhật điểm.');
        return data;
      },
      async saveCrmRecord({ studentId, source, status, enrollmentIntent, advisorAccountId, feeTotal, feePaid, upsellDueOn, nextFeeReminderOn, notes, archivedAt }) {
        const payload = { student_id: studentId, ...(source !== undefined ? { source } : {}), ...(status !== undefined ? { status } : {}), ...(enrollmentIntent !== undefined ? { enrollment_intent: enrollmentIntent } : {}), ...(advisorAccountId !== undefined ? { advisor_account_id: advisorAccountId } : {}), ...(feeTotal !== undefined ? { fee_total: Number(feeTotal) } : {}), ...(feePaid !== undefined ? { fee_paid: Number(feePaid) } : {}), ...(upsellDueOn !== undefined ? { upsell_due_on: upsellDueOn || null } : {}), ...(nextFeeReminderOn !== undefined ? { next_fee_reminder_on: nextFeeReminderOn || null } : {}), ...(notes !== undefined ? { notes } : {}), ...(archivedAt !== undefined ? { archived_at: archivedAt || null } : {}) };
        const { data, error } = await client.from('student_crm').upsert(payload, { onConflict: 'student_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể cập nhật CRM.');
        return data;
      },
      async createCrmStudent({ studentId, fullName, phone = '', email = '', source = '', status = 'Đang tư vấn', enrollmentIntent = 'lead', classId = '', advisorAccountId = null, feeTotal = 0, nextFeeReminderOn = null }) {
        const { data, error } = await client.rpc('create_crm_student', {
          p_student_id: studentId, p_full_name: fullName, p_phone: phone || null,
          p_email: email || null, p_source: source || null, p_crm_status: status,
          p_enrollment_intent: enrollmentIntent, p_class_id: classId || null,
          p_advisor_account_id: advisorAccountId || null, p_fee_total: Number(feeTotal) || 0,
          p_next_fee_reminder_on: nextFeeReminderOn || null,
        });
        if (error) throw new Error(error.message || 'Không thể tạo học viên trên CRM.');
        return data;
      },
      async deleteStudentPermanently({ studentId }) {
        const { error } = await client.rpc('delete_student_permanently', { p_student_id: studentId });
        if (error) throw new Error(error.message || 'Không thể xóa vĩnh viễn học viên.');
      },
      async createStudentLogin({ studentId, initialPassword = '123456' }) {
        return studentLoginApi({ studentId, password: initialPassword, rebuild: false });
      },
      async resetStudentLoginPassword({ studentId, password }) {
        // Rebuild repairs any legacy account created by the old SQL path.
        return studentLoginApi({ studentId, password, rebuild: true });
      },
      async assignCrmStudentToClass({ studentId, classId = '', enrollmentIntent = 'official' }) {
        const { error } = await client.rpc('assign_crm_student_to_class', {
          p_student_id: studentId, p_class_id: classId || null, p_enrollment_intent: enrollmentIntent,
        });
        if (error) throw new Error(error.message || 'Không thể xếp lớp cho học viên.');
      },
      async recordFeePayment({ studentId, classId, amount, paidOn, note = '' }) {
        const { data: { user } } = await client.auth.getUser();
        const { data, error } = await client.from('fee_payments').insert({ student_id: studentId, class_id: classId || null, amount: Number(amount), paid_on: paidOn, note, recorded_by: user?.id || null }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu lần đóng học phí.');
        return data;
      },
      async createTeacherFolder({ name, parentId = null }) {
        const { data: { user } } = await client.auth.getUser();
        if (!user) throw new Error('Phiên đăng nhập đã hết hạn.');
        const { data, error } = await client.from('teacher_document_folders').insert({ teacher_account_id:user.id, parent_id:parentId||null, name }).select().single();
        if (error) throw new Error(error.message || 'Không thể tạo folder tài liệu.');
        return data;
      },
      async updateTeacherFolder({ folderId, name, parentId = undefined }) {
        const update={};
        if(name!==undefined) update.name=name;
        if(parentId!==undefined) update.parent_id=parentId||null;
        const { data, error } = await client.from('teacher_document_folders').update(update).eq('id', folderId).select().single();
        if (error) throw new Error(error.message || 'Không thể đổi tên folder.');
        return data;
      },
      async deleteTeacherFolder({ folderId }) {
        const { data: allFolders, error: folderError } = await client.from('teacher_document_folders').select('id,parent_id').order('created_at');
        if (folderError) throw new Error(folderError.message || 'Không thể đọc folder tài liệu.');
        const removed=new Set([folderId]); let changed=true;
        while(changed){changed=false;(allFolders||[]).forEach(folder=>{if(removed.has(folder.parent_id)&&!removed.has(folder.id)){removed.add(folder.id);changed=true;}});}
        const { data: documents, error: documentError } = await client.from('teacher_documents').select('storage_path').in('folder_id',[...removed]);
        if (documentError) throw new Error(documentError.message || 'Không thể xoá tài liệu trong folder.');
        const paths=(documents||[]).map(item=>item.storage_path).filter(Boolean);
        if(paths.length){const { error }=await client.storage.from('ipu-teacher-documents').remove(paths);if(error) throw new Error(error.message||'Không thể xoá file đã tải lên.');}
        const { error }=await client.from('teacher_document_folders').delete().eq('id',folderId);
        if(error) throw new Error(error.message||'Không thể xoá folder.');
      },
      async saveTeacherDocument({ id = null, folderId, name, externalUrl = null, storagePath = null, mimeType = null }) {
        const payload={ ...(id?{id}:{}), folder_id:folderId, name, source_kind:storagePath?'uploaded_file':'external_link', mime_type:mimeType, storage_path:storagePath, external_url:externalUrl };
        const { data, error }=await client.from('teacher_documents').upsert(payload).select().single();
        if(error) throw new Error(error.message||'Không thể lưu tài liệu.');
        return data;
      },
      async renameTeacherDocument({ documentId, name }) {
        const { data,error }=await client.from('teacher_documents').update({name}).eq('id',documentId).select().single();
        if(error) throw new Error(error.message||'Không thể đổi tên tài liệu.'); return data;
      },
      async copyTeacherDocument({ folderId, name, externalUrl = null, storagePath = null, mimeType = null }) {
        if(!storagePath) return this.saveTeacherDocument({folderId,name,externalUrl});
        const { data:source, error:downloadError }=await client.storage.from('ipu-teacher-documents').download(storagePath);
        if(downloadError || !source) throw new Error(downloadError?.message||'Không thể đọc file gốc để tạo bản sao.');
        const copiedFile=new File([source],name,{type:mimeType||source.type||'application/octet-stream'});
        return this.uploadTeacherDocument({folderId,file:copiedFile});
      },
      async deleteTeacherDocument({ documentId, storagePath = null }) {
        if(storagePath){const {error:storageError}=await client.storage.from('ipu-teacher-documents').remove([storagePath]);if(storageError) throw new Error(storageError.message||'Không thể xoá file đã tải lên.');}
        const {error}=await client.from('teacher_documents').delete().eq('id',documentId);if(error) throw new Error(error.message||'Không thể xoá tài liệu.');
      },
      async getTeacherDocumentSignedUrl({ storagePath, downloadName = null }) {
        if(!storagePath) throw new Error('Tài liệu chưa có đường dẫn lưu trữ.');
        const options=downloadName?{download:downloadName}:undefined;
        const {data,error}=await client.storage.from('ipu-teacher-documents').createSignedUrl(storagePath,3600,options);
        if(error||!data?.signedUrl) throw new Error(error?.message||'Không thể tạo đường dẫn tải file. Hãy thử tải lại trang hoặc upload lại file.');
        return data.signedUrl;
      },
      async saveFeedbackTemplate({ id = null, name, category = 'general', contentHtml }) {
        const { data:{user} }=await client.auth.getUser();
        if(!user) throw new Error('Phiên đăng nhập đã hết hạn.');
        const payload={...(id?{id}:{}),teacher_account_id:user.id,name,category,content_html:contentHtml};
        const {data,error}=await client.from('teacher_feedback_templates').upsert(payload).select().single();
        if(error) throw new Error(error.message||'Không thể lưu mẫu phản hồi.');
        return data;
      },
      async deleteFeedbackTemplate({ templateId }) {
        const {error}=await client.from('teacher_feedback_templates').delete().eq('id',templateId);
        if(error) throw new Error(error.message||'Không thể xoá mẫu phản hồi.');
      },
      async uploadTeacherDocument({ folderId, file }) {
        const { data:{user} }=await client.auth.getUser(); if(!user) throw new Error('Phiên đăng nhập đã hết hạn.');
        const safeName=String(file.name||'file').replace(/[^a-zA-Z0-9._-]/g,'_');
        const path=`${user.id}/${crypto.randomUUID()}-${safeName}`;
        const {error:uploadError}=await client.storage.from('ipu-teacher-documents').upload(path,file,{upsert:false,contentType:file.type||undefined});
        if(uploadError) throw new Error(uploadError.message||'Không thể tải file lên IPU.');
        try{
          const document=await this.saveTeacherDocument({folderId,name:file.name,storagePath:path,mimeType:file.type||null});
          const { data:signed }=await client.storage.from('ipu-teacher-documents').createSignedUrl(path,3600);
          return {...document,signed_url:signed?.signedUrl||null};
        }
        catch(error){await client.storage.from('ipu-teacher-documents').remove([path]);throw error;}
      },
      async shareTeacherFolder({ classId, folderId }) {
        const { data:{user} }=await client.auth.getUser();
        const { data,error }=await client.from('class_resource_shares').upsert({class_id:classId,folder_id:folderId,shared_by:user?.id||null}).select().single();
        if(error) throw new Error(error.message||'Không thể chia sẻ folder cho lớp.'); return data;
      },
      async uploadCertificateTemplate({ curriculumId, file, name }) {
        const safeName=String(file.name||'template.pdf').replace(/[^a-zA-Z0-9._-]/g,'_');
        const path=`${curriculumId}/${crypto.randomUUID()}-${safeName}`;
        const {error:uploadError}=await client.storage.from('ipu-certificate-templates').upload(path,file,{upsert:false,contentType:'application/pdf'});
        if(uploadError) throw new Error(uploadError.message||'Không thể tải template chứng chỉ lên IPU.');
        const {data:existing}=await client.from('certificate_templates').select('name_field,completion_date_field').eq('curriculum_id',curriculumId).maybeSingle();
        const {data,error}=await client.from('certificate_templates').upsert({curriculum_id:curriculumId,name:name||file.name,front_storage_path:path,back_storage_path:path,name_field:existing?.name_field||{},completion_date_field:existing?.completion_date_field||{}},{onConflict:'curriculum_id'}).select().single();
        if(error){await client.storage.from('ipu-certificate-templates').remove([path]);throw new Error(error.message||'Không thể lưu template chứng chỉ.');}
        const {data:signed}=await client.storage.from('ipu-certificate-templates').createSignedUrl(path,3600);
        return {...data,front_signed_url:signed?.signedUrl||null,back_signed_url:signed?.signedUrl||null};
      },
      async saveCalendarEntry({ id, scope, classId = null, teacherAccountId = null, startsOn, endsOn, title, exceptionClassIds = [] }) {
        const { data: { user } } = await client.auth.getUser();
        const payload = { ...(id ? { id } : {}), scope, class_id: classId, teacher_account_id: teacherAccountId, starts_on: startsOn, ends_on: endsOn, title, exception_class_ids: exceptionClassIds, created_by: user?.id || null };
        const { data, error } = await client.from('class_calendar_entries').upsert(payload).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu ngày nghỉ.');
        return data;
      },
      async saveStudentExamPlan({ studentId, plannedExamOn }) {
        const { data: { user } } = await client.auth.getUser();
        const { data, error } = await client.from('student_exam_plans').upsert({ student_id: studentId, planned_exam_on: plannedExamOn || null, updated_by: user?.id || null }, { onConflict: 'student_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể cập nhật dự tính thi.');
        return data;
      },
      async updateMasterCurriculumName({ curriculumId, name }) {
        const { data, error } = await client.from('curricula').update({ name }).eq('curriculum_id', curriculumId).select().single();
        if (error) throw new Error(error.message || 'Không thể đổi tên giáo án.');
        return data;
      },
      async saveMasterSessionTitle({ revisionId, session, title }) {
        const { data, error } = await client.from('curriculum_sessions').update({ title })
          .eq('revision_id', revisionId).eq('session_number', session).select().single();
        if (error) throw new Error(error.message || 'Không thể đổi tên Buổi.');
        return data;
      },
      async saveCurriculumDeadlineRule({ curriculumId, taskKind, submitDays, markDays }) {
        const submitAtCourseEnd = submitDays === 'course_end';
        const markAtCourseEnd = markDays === 'course_end';
        const { data: { user } } = await client.auth.getUser();
        const { data, error } = await client.from('curriculum_deadline_rules').upsert({
          curriculum_id: curriculumId,
          task_kind: taskKind,
          submit_deadline_days: submitAtCourseEnd ? null : Number(submitDays),
          mark_deadline_days: markAtCourseEnd ? null : Number(markDays),
          submit_due_at_course_end: submitAtCourseEnd,
          mark_due_at_course_end: markAtCourseEnd,
          updated_by: user?.id || null,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'curriculum_id,task_kind' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu quy tắc deadline.');
        return data;
      },
      async saveClassTask({ id, classId, taskCode, session, title, shortTitle, taskKind, instructionsHtml = '', resourceUrl = null, promptImagePath = null, minimumWords = null, requiresTeacherMarking = false, submitDueAt = null, markDueAt = null, archivedAt = null, taskData = {} }) {
        const { data: { user } } = await client.auth.getUser();
        const { data, error } = await client.from('class_tasks').upsert({
          ...(id ? { id } : {}), class_id: classId, task_code: taskCode,
          session_number: session, source: 'teacher_extra', title,
          short_title: shortTitle || null, task_kind: taskKind,
          instructions_html: instructionsHtml || '', resource_url: resourceUrl || null,
          prompt_image_path: promptImagePath || null, minimum_words: minimumWords,
          requires_teacher_marking: Boolean(requiresTeacherMarking),
          commitment_eligible: false, submit_due_at: submitDueAt || null,
          mark_due_at: markDueAt || null, archived_at: archivedAt || null,
          task_data: taskData || {}, updated_by: user?.id || null,
        }, { onConflict: 'class_id,task_code' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu task riêng của lớp.');
        return data;
      },
      async uploadClassTaskImage(file, classId) {
        const safeName = String(file.name || 'prompt').replace(/[^a-zA-Z0-9._-]/g, '-');
        const path = `class-extra/${classId}/${Date.now()}-${safeName}`;
        const { error } = await client.storage.from('ipu-curriculum-assets').upload(path, file, { upsert: false, contentType: file.type || 'image/*' });
        if (error) throw new Error(error.message || 'Không thể tải ảnh đề lên IPU.');
        // Persist the immutable Storage object path, never a public/signed URL.
        return path;
      },
      // Đề cũ có ảnh dán thẳng (base64) trong nội dung: đếm và chuyển ra kho tệp.
      // Chỉ dùng các trường mà web ký link ảnh khi tải (instructions_html và
      // task_data.templateHtml/promptHtml/questionHtml/instructions).
      countInlineTaskImages() {
        const fields = row => [row?.instructions_html, row?.prompt_image_path, ...['templateHtml', 'promptHtml', 'questionHtml', 'instructions'].map(key => row?.task_data?.[key])];
        return Object.values(taskRowCaches).reduce((total, map) => total + [...map.values()].filter(row => fields(row).some(value => typeof value === 'string' && value.includes('data:image'))).length, 0);
      },
      async moveInlineTaskImagesToStorage(onProgress = () => {}) {
        const htmlKeys = ['templateHtml', 'promptHtml', 'questionHtml', 'instructions'];
        const hasData = value => typeof value === 'string' && value.includes('data:image');
        const jobs = [];
        for (const [table, map] of Object.entries(taskRowCaches)) for (const row of map.values()) {
          if ([row?.instructions_html, row?.prompt_image_path, ...htmlKeys.map(key => row?.task_data?.[key])].some(hasData)) jobs.push({ table, row });
        }
        let images = 0; const failed = [];
        const upload = async (dataUrl, table, rowId, index) => {
          const blob = await (await fetch(dataUrl)).blob();
          const type = /^image\/(png|jpeg|webp|gif)$/.test(blob.type) ? blob.type : 'image/png';
          const path = `inline-cleanup/${table}/${rowId}/${Date.now()}-${index}.${type.split('/')[1].replace('jpeg', 'jpg')}`;
          const { error } = await client.storage.from('ipu-curriculum-assets').upload(path, blob, { upsert: false, contentType: type, cacheControl: '3600' });
          if (error) throw new Error(error.message || 'Không tải được ảnh lên kho tệp.');
          images += 1;
          return path;
        };
        const cleanHtml = async (html, table, rowId) => {
          if (!hasData(html)) return html;
          const holder = document.createElement('div'); holder.innerHTML = html;
          let index = 0;
          for (const image of holder.querySelectorAll('img[src^="data:image"]')) {
            const path = await upload(image.getAttribute('src'), table, rowId, index++);
            image.setAttribute('data-ipu-storage-path', path); image.setAttribute('src', path);
          }
          return holder.innerHTML;
        };
        for (const [position, { table, row }] of jobs.entries()) {
          onProgress(position + 1, jobs.length);
          try {
            const update = {};
            if (hasData(row.instructions_html)) update.instructions_html = await cleanHtml(row.instructions_html, table, row.id);
            if (hasData(row.prompt_image_path) && row.prompt_image_path.startsWith('data:image')) update.prompt_image_path = await upload(row.prompt_image_path, table, row.id, 99);
            if (htmlKeys.some(key => hasData(row.task_data?.[key]))) {
              const taskData = { ...(row.task_data || {}) };
              for (const key of htmlKeys) if (hasData(taskData[key])) taskData[key] = await cleanHtml(taskData[key], table, row.id);
              update.task_data = taskData;
            }
            const { error } = await client.from(table).update(update).eq('id', row.id);
            if (error) throw new Error(error.message);
          } catch (error) { failed.push(`${row.title || row.id}: ${error.message}`); }
        }
        return { tasks: jobs.length - failed.length, images, failed };
      },
      async createSignedCurriculumAssetUrl({ path }) {
        if (!path) throw new Error('Không tìm thấy ảnh cần mở.');
        const { data, error } = await client.storage.from('ipu-curriculum-assets').createSignedUrl(path, 3600);
        if (error || !data?.signedUrl) throw new Error(error?.message || 'Không thể mở ảnh vừa tải lên.');
        return data.signedUrl;
      },
      async recordRealExamAttempt({ studentId, examDate, listening = null, reading = null, writing = null, speaking = null }) {
        const { data: { user } } = await client.auth.getUser();
        const { data, error } = await client.from('real_exam_attempts').insert({ student_id: studentId, exam_date: examDate, listening, reading, writing, speaking, recorded_by: user?.id || null }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu lần thi thật.');
        return data;
      },
      async saveCertificatePreference({ studentId, curriculumId, displayedName, completionDate, nameSize }) {
        const { data, error } = await client.from('student_certificate_preferences').upsert({
          student_id: studentId, curriculum_id: curriculumId, displayed_name: displayedName || '',
          completion_date: completionDate || null, name_size: Number(nameSize) || 74, updated_at: new Date().toISOString(),
        }, { onConflict: 'student_id,curriculum_id' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu thông tin chứng chỉ.');
        return data;
      },
      async createCurriculum({ curriculumId, name, levelName = null, sessionCount, versionLabel = '1.0' }) {
        const { data: { user } } = await client.auth.getUser();
        if (!user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        const { data: curriculum, error: curriculumError } = await client.from('curricula').insert({
          curriculum_id: curriculumId, name, level_name: levelName || name,
          session_count: sessionCount, active: true, created_by: user.id,
        }).select().single();
        if (curriculumError) throw new Error(curriculumError.message || 'Không thể tạo giáo án.');
        const { data: revision, error: revisionError } = await client.from('curriculum_revisions').insert({
          curriculum_id: curriculumId, version_label: versionLabel, status: 'published',
          change_note: 'Khởi tạo trực tiếp từ IPU', created_by: user.id, published_at: new Date().toISOString(),
        }).select().single();
        if (revisionError) {
          await client.from('curricula').delete().eq('curriculum_id', curriculumId);
          throw new Error(revisionError.message || 'Không thể tạo phiên bản giáo án.');
        }
        const rows = Array.from({ length: sessionCount }, (_, index) => ({
          revision_id: revision.id, session_number: index + 1, title: `Buổi ${index + 1}`,
        }));
        const { data: sessions, error: sessionsError } = await client.from('curriculum_sessions').insert(rows).select();
        if (sessionsError) throw new Error(sessionsError.message || 'Không thể tạo các buổi học.');
        return { curriculum, revision, sessions: sessions || [] };
      },
      // Master-curriculum authoring is intentionally performed in the browser
      // with the signed-in Academic account.  RLS is the authority: a learner
      // or teacher cannot call these methods successfully.
      async saveMasterTask(task) {
        // Saving changes the master curriculum for future classes. Existing
        // classes are deliberately not touched here: Academic chooses their
        // rollout separately, so a class-task UUID (and all submissions and
        // feedback attached to it) can remain stable.
        let revisionId = task.revisionId;
        if (!revisionId) revisionId = (await ensureCurriculumRevision({ curriculumId: task.curriculumId })).id;
        if (!revisionId) throw new Error('Giáo án này chưa có dữ liệu hợp lệ. Vui lòng thử lại.');
        const { data, error } = await client.from('curriculum_tasks').upsert({
          revision_id: revisionId,
          task_code: task.taskCode,
          session_number: task.session,
          task_kind: task.taskKind,
          title: task.title,
          short_title: task.shortTitle || null,
          instructions_html: task.instructionsHtml || '',
          resource_url: task.resourceUrl || null,
          prompt_image_path: task.promptImagePath || null,
          minimum_words: task.minimumWords ?? null,
          requires_teacher_marking: Boolean(task.requiresTeacherMarking),
          commitment_eligible: Boolean(task.commitmentEligible),
          submit_deadline_days: task.submitDeadlineDays ?? null,
          mark_deadline_days: task.markDeadlineDays ?? null,
          submit_due_at_course_end: Boolean(task.submitDueAtCourseEnd),
          mark_due_at_course_end: Boolean(task.markDueAtCourseEnd),
          is_exam: Boolean(task.isExam),
          archived_at: task.archivedAt || null,
          task_data: task.taskData || {},
        }, { onConflict: 'revision_id,task_code' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu task vào Supabase.');
        return { ...data, revisionId };
      },
      async createCurriculumTaskUpdate({ curriculumId, curriculumTaskId, taskCode, payload, scope, classIds = [], includePastSessions = false, effectiveAt, note = '' }) {
        const { data, error } = await client.rpc('queue_curriculum_task_update', {
          target_curriculum_id: curriculumId,
          target_curriculum_task_id: curriculumTaskId,
          target_task_code: taskCode,
          update_payload: payload,
          target_scope: scope,
          target_class_ids: classIds,
          include_past_sessions: includePastSessions,
          effective_at_value: effectiveAt,
          update_note: note,
        });
        if (error) throw new Error(error.message || 'Không thể xếp lịch cập nhật giáo án.');
        return data;
      },
      async applyDueCurriculumTaskUpdates() {
        const { data, error } = await client.rpc('apply_due_curriculum_task_updates');
        if (error) throw new Error(error.message || 'Không thể áp dụng cập nhật giáo án.');
        return data;
      },
      async saveTaskType({ taskKind, label, baseTaskKind, submissionMode, defaultRequiresTeacherMarking = false }) {
        const { data: { user } } = await client.auth.getUser();
        const { data, error } = await client.from('task_type_catalog').upsert({
          task_kind: taskKind, label, base_task_kind: baseTaskKind,
          submission_mode: submissionMode,
          default_requires_teacher_marking: Boolean(defaultRequiresTeacherMarking),
          teacher_class_only: false, active: true, created_by: user?.id || null,
        }, { onConflict: 'task_kind' }).select().single();
        if (error) throw new Error(error.message || 'Không thể lưu loại task mới trên IPU.');
        return data;
      },
      async setMasterTaskLifecycle({ masterTaskId, archivedAt = null, commitmentEligible = false, submitDueAt = null, markDueAt = null }) {
        const { data:task, error:taskError }=await client.from('curriculum_tasks').update({ archived_at:archivedAt, commitment_eligible:Boolean(commitmentEligible) }).eq('id',masterTaskId).select().single();
        if(taskError) throw new Error(taskError.message||'Không thể cập nhật task gốc.');
        return task;
      },
      async uploadCurriculumImage(file, curriculumId) {
        if (!file) return null;
        const extension = (file.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase();
        const objectPath = `${curriculumId}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
        const { error } = await client.storage.from('ipu-curriculum-assets').upload(objectPath, file, {
          cacheControl: '3600', upsert: false, contentType: file.type || 'image/png',
        });
        if (error) throw new Error(error.message || 'Không thể tải ảnh đề lên Supabase Storage.');
        // The UI creates a fresh signed display URL every time it reads this
        // path. This remains valid even if the bucket is private.
        return objectPath;
      },
      async listStaff() { return adminApi({ method: 'GET' }); },
      async createStaff(payload) {
        await adminApi({ method: 'POST', body: JSON.stringify({ action: 'create', ...payload }) });
        return adminApi({ method: 'GET' });
      },
      async updateStaff(payload) {
        await adminApi({ method: 'POST', body: JSON.stringify({ action: 'update', ...payload }) });
        return adminApi({ method: 'GET' });
      },
      async resetStaffPassword(accountId, password) {
        await adminApi({ method: 'POST', body: JSON.stringify({ action: 'reset-password', accountId, password }) });
        return adminApi({ method: 'GET' });
      },
      async deleteStaff(accountId) {
        await adminApi({ method: 'POST', body: JSON.stringify({ action: 'delete', accountId }) });
        return adminApi({ method: 'GET' });
      },
      async updateOwnPassword(password) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw new Error('Không thể đổi mật khẩu.');
        return true;
      },
      async signOut() {
        Object.values(taskRowCaches).forEach(map => map.clear());
        taskRowCacheOwner = null; deviceCacheSignature = '';
        await clearDeviceTaskCache();
        await client.auth.signOut();
      },
    };
  } catch (error) {
    // Do not silently fall back to local demo credentials when live auth was
    // requested but its configuration or SDK could not be initialized.
    const message = String(error?.message || '').toLowerCase();
    const networkFailure = /failed to fetch|network|timed? ?out|connection refused/.test(message);
    return {
      enabled: false,
      initializationError: new Error(networkFailure
        ? 'Không tải được dịch vụ đăng nhập IPU. Kiểm tra kết nối mạng rồi thử lại.'
        : 'Dịch vụ đăng nhập IPU chưa khởi động được. Quản trị viên cần kiểm tra cấu hình Supabase.'),
    };
  }
}
