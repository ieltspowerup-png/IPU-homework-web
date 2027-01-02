/*
 * Nơi DUY NHẤT nói chuyện với Supabase. Phần còn lại của web chỉ gọi qua các "cửa" ở đây:
 *   read / readAll / readChanged   đọc bảng
 *   insert / update / upsert / remove   ghi bảng
 *   rpc                           gọi hàm trong database
 *   files / signUrls              kho tệp
 *   watchChanges                  realtime
 *   auth                          đăng nhập và phiên
 *   callFunction                  Edge Function
 * Muốn chuyển khỏi Supabase: viết lại file này, giữ nguyên tên cửa và dạng trả về { data, error }.
 * Bản cho máy chủ riêng (cùng tên cửa) nằm ở ipu-gateway.js.
 * Các cửa đọc/ghi chỉ dựng câu lệnh, không tự xử lý lỗi: thông báo lỗi là việc của nơi gọi.
 */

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

// Incremental reader for large, rarely-changing tables (class_tasks,
// curriculum_tasks). The first read downloads every row. Later reads download
// only a light index (id + updated_at) and then fetch just the rows that are
// new or changed, so an automatic refresh no longer re-downloads every task's
// long instruction HTML. Rows that disappeared from the index (deleted, or no
// longer visible under RLS) are dropped from the cache. The returned rows are
// complete `select('*')` rows, exactly the shape the full read returned.
export async function readRowsIncrementally(client, table, cache, { fetchBatchSize = 50, pageSize, filter = query => query } = {}) {
  const readAll = async () => {
    const { data, error } = await selectAllPages(client, table, '*', { pageSize, filter });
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
  const { data: index, error: indexError } = await selectAllPages(client, table, 'id,updated_at', { pageSize, filter });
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

// Keep normal sign-ins scoped to this browser tab. Only store a refreshable
// session persistently when the user explicitly chooses Remember me.
export function createAuthStorage() {
  return {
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
}

export async function createSupabaseAuthClient(config) {
  if (!config?.url || !config?.publishableKey) {
    throw new Error('IPU authentication has not been enabled for this environment.');
  }
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, storage: createAuthStorage(), autoRefreshToken: true, detectSessionInUrl: true },
  });
}

// Điều kiện và kiểu trả về dùng chung cho mọi cửa đọc/ghi.
//   where: { cột: giá trị }        bằng
//   whereIn: { cột: [giá trị] }    nằm trong danh sách
//   order: [cột, tuỳ chọn]   limit: số dòng
//   returning: true hoặc 'cột,cột'  trả lại dòng vừa ghi
//   one: 'single' (đúng một dòng) hoặc 'maybeSingle' (không hoặc một dòng)
function shape(query, { where, whereIn, order, limit, returning, one } = {}) {
  if (where) for (const [column, value] of Object.entries(where)) query = query.eq(column, value);
  if (whereIn) for (const [column, values] of Object.entries(whereIn)) query = query.in(column, values);
  if (returning) query = returning === true ? query.select() : query.select(returning);
  if (order) query = query.order(...order);
  if (limit !== undefined) query = query.limit(limit);
  if (one) query = query[one]();
  return query;
}

export function createDataGateway(client, config) {
  return {
    read: (table, columns, options) => shape(client.from(table).select(columns), options),
    readAll: (table, columns, options) => selectAllPages(client, table, columns, options),
    readChanged: (table, cache, { whereIn } = {}) => readRowsIncrementally(client, table, cache, whereIn ? { filter: query => shape(query, { whereIn }) } : {}),
    insert: (table, values, options) => shape(client.from(table).insert(values), options),
    update: (table, values, options) => shape(client.from(table).update(values), options),
    upsert: (table, values, { onConflict, ...options } = {}) => shape(onConflict ? client.from(table).upsert(values, { onConflict }) : client.from(table).upsert(values), options),
    remove: (table, options) => shape(client.from(table).delete(), options),
    rpc: (...call) => client.rpc(...call),
    files: bucket => client.storage.from(bucket),
    signUrls: (bucket, paths, expiresIn, cache) => createSignedUrlMap(client.storage, bucket, paths, expiresIn, cache),
    watchChanges(channelName, onChange) {
      const channel = client.channel(channelName)
        .on('postgres_changes', { event: '*', schema: 'public' }, onChange)
        .subscribe();
      return () => client.removeChannel(channel);
    },
    auth: {
      getUser: () => client.auth.getUser(),
      getSession: () => client.auth.getSession(),
      signInWithPassword: credentials => client.auth.signInWithPassword(credentials),
      setSession: tokens => client.auth.setSession(tokens),
      signOut: () => client.auth.signOut(),
      updateUser: changes => client.auth.updateUser(changes),
    },
    // token: phiên của người dùng; không có thì dùng khoá publishable (đăng nhập bằng số điện thoại).
    callFunction: (name, { token = config.publishableKey, headers, ...options } = {}) => fetch(`${config.url}/functions/v1/${name}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', apikey: config.publishableKey, Authorization: `Bearer ${token}`, ...(headers || {}) },
    }),
  };
}
