// Chuyển dữ liệu cũ (Supabase) sang máy chủ riêng. Cách dùng: HUONG-DAN-CHUYEN-DU-LIEU.md.
// Nguồn CHỈ ĐỌC: database trong một giao dịch "read only", tệp bằng yêu cầu GET.
// Đích: dòng chép trong MỘT giao dịch (đứt giữa chừng thì còn nguyên); tệp đã đủ dung lượng thì không tải lại.
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { migrate } from '../src/migrate.mjs';
import { singleConnection } from '../src/pg-db.mjs';

// "Tài liệu của tôi" của giáo viên đã bỏ khỏi web; chỉ chép khi được yêu cầu.
const DOC_TABLES = ['public.teacher_document_folders', 'public.teacher_documents', 'public.class_resource_shares', 'public.teacher_feedback_templates'];
const DOC_BUCKET = 'ipu-teacher-documents';
const EXTRA_TABLES = ['auth.users', 'auth.identities', 'storage.buckets', 'storage.objects'];
const SEEDED = new Set(['public.task_type_catalog', 'storage.buckets']); // migration tự thêm dòng vào đây
const BATCH = 200;

class TransferError extends Error {}
const stop = message => { throw new TransferError(message); };

const quote = name => `"${name.replaceAll('"', '""')}"`;
const table = name => name.split('.').map(quote).join('.');
const only = (name, includeDocs) => (name === 'storage.objects' && !includeDocs ? `where bucket_id is distinct from '${DOC_BUCKET}'` : '');

// Hai bên phải viết giá trị ra chữ giống hệt nhau thì mới chép và so được.
async function sameTextFormat(tx) {
  for (const setting of [`timezone = 'UTC'`, `datestyle = 'ISO, YMD'`, `intervalstyle = 'postgres'`, `extra_float_digits = 3`, `bytea_output = 'hex'`,
    'row_security = off', 'statement_timeout = 0']) await tx.query(`set local ${setting}`);
}

const one = async (tx, sql, params) => (await tx.query(sql, params)).rows[0];

// Cột của từng bảng: tên, kiểu, có tự tính không.
async function columnsOf(tx) {
  const { rows } = await tx.query(`
    select n.nspname || '.' || c.relname as "table", a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attgenerated <> '' as generated
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relkind in ('r', 'p') and n.nspname in ('public', 'auth', 'storage')
     order by 1, a.attnum`);
  const tables = new Map();
  for (const row of rows) {
    if (!tables.has(row.table)) tables.set(row.table, []);
    tables.get(row.table).push(row);
  }
  return tables;
}

const inScope = (tables, includeDocs) => [...tables.keys()]
  .filter(name => (name.startsWith('public.') || EXTRA_TABLES.includes(name)) && (includeDocs || !DOC_TABLES.includes(name)));

// Mật khẩu kiểu khác "$2a$" cần người xem lại. Chỉ đếm, không bao giờ in ra.
const passwordCounts = tx => one(tx, `
  select count(*) filter (where coalesce(encrypted_password, '') <> '' and left(encrypted_password, 4) <> '$2a$')::int as other,
         count(*) filter (where coalesce(encrypted_password, '') = '')::int as empty
    from auth.users`);

async function describeSource(tx, includeDocs) {
  await tx.query('set transaction isolation level repeatable read read only');
  await sameTextFormat(tx);
  if ((await one(tx, `select to_regclass('ipu_server.migrations') is not null as ours`)).ours) {
    stop('Database NGUỒN lại là database của máy chủ riêng. Có lẽ SOURCE_DATABASE_URL và DATABASE_URL bị đổi chỗ.');
  }
  const columns = await columnsOf(tx);
  if (!columns.has('auth.users')) stop('Database NGUỒN không có bảng auth.users, không giống database Supabase.');
  const tables = {};
  for (const name of inScope(columns, includeDocs)) {
    tables[name] = (await one(tx, `select count(*)::int as n from ${table(name)} ${only(name, includeDocs)}`)).n;
  }
  const passwords = await passwordCounts(tx);
  const files = columns.has('storage.objects') ? await one(tx, `
    select count(*)::int as count, coalesce(sum((metadata ->> 'size')::bigint), 0)::text as bytes
      from storage.objects ${only('storage.objects', includeDocs)}`) : { count: 0, bytes: 0 };
  return { columns, tables, otherPasswords: passwords.other, emptyPasswords: passwords.empty, files: { count: files.count, bytes: Number(files.bytes) } };
}

// Đích phải là database trắng hoặc của máy chủ riêng; migration sẽ ghi vào đó.
async function prepareTarget(target) {
  const state = await one(target, `select to_regclass('ipu_server.migrations') is not null as ours,
    exists (select 1 from pg_namespace where nspname in ('auth', 'storage')) or exists (select 1 from pg_tables where schemaname = 'public') as used`);
  if (!state.ours && state.used) stop('Database ĐÍCH đã có bảng nhưng không phải database của máy chủ riêng. Không ghi gì vào đó.');
  await migrate(target);
  await target.exec('create table if not exists ipu_server.transfer (source text not null, include_docs boolean not null, summary jsonb not null, done_at timestamptz not null default now())');
}

// Cột chép được của một bảng, và biểu thức đọc ở nguồn.
function plan(name, sourceColumns, targetColumns) {
  const inSource = new Set(sourceColumns.map(column => column.name));
  const inTarget = new Set(targetColumns.map(column => column.name));
  const lost = sourceColumns.filter(column => name.startsWith('public.') && !inTarget.has(column.name));
  if (lost.length) stop(`Bảng ${name} ở nguồn có cột máy chủ mới không có: ${lost.map(c => c.name).join(', ')}. Cần cập nhật mã máy chủ trước.`);
  const columns = targetColumns.filter(column => !column.generated && inSource.has(column.name));
  const read = columns.map(column => {
    // Supabase bản mới ghi người tải tệp vào owner_id.
    if (name === 'storage.objects' && column.name === 'owner' && inSource.has('owner_id')) {
      return `coalesce(owner, case when owner_id ~ '^[0-9a-fA-F-]{36}$' then owner_id::uuid end)`;
    }
    return quote(column.name);
  });
  return { name, columns, read };
}

// Dấu vân tay nội dung của cả bảng, để đối chiếu hai bên.
async function fingerprint(tx, { name, columns }, read, filter) {
  const values = columns.map((column, i) => {
    const value = name === 'storage.objects' && column.name === 'metadata' ? `(coalesce(${read[i]}, '{}'::jsonb) - 'blob')` : read[i];
    return `(${value})::text`;
  });
  return one(tx, `select count(*)::int as n, md5(coalesce(string_agg(h, '' order by h), '')) as hash
    from (select md5(row(${values.join(', ')})::text) as h from ${table(name)} ${filter}) rows`);
}

async function copyTable(from, to, item, filter) {
  const { name, columns, read } = item;
  await from.query(`declare ipu_copy no scroll cursor for select ${read.map((value, i) => `(${value})::text as c${i}`).join(', ')} from ${table(name)} ${filter}`);
  const into = `insert into ${table(name)} (${columns.map(c => quote(c.name)).join(', ')}) overriding system value values `;
  const conflict = name === 'storage.buckets' ? ' on conflict (id) do nothing' : ''; // bucket do migration định nghĩa được giữ nguyên
  for (;;) {
    const { rows } = await from.query(`fetch ${BATCH} from ipu_copy`);
    if (!rows.length) break;
    const params = [];
    const tuples = rows.map(row => `(${columns.map((column, i) => `$${params.push(row[`c${i}`])}::text::${column.type}`).join(', ')})`);
    await to.query(into + tuples.join(', ') + conflict, params);
  }
  await from.query('close ipu_copy');
}

// Khi chép, trigger và khoá ngoại tạm tắt, nên phải tự soát dòng mồ côi trước khi lưu.
async function checkForeignKeys(tx) {
  const { rows } = await tx.query(`
    select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
           array_agg(a.attname::text order by k.i) as child_columns, array_agg(b.attname::text order by k.i) as parent_columns
      from pg_constraint c
      join lateral unnest(c.conkey, c.confkey) with ordinality k(child, parent, i) on true
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.child
      join pg_attribute b on b.attrelid = c.confrelid and b.attnum = k.parent
      join pg_namespace n on n.oid = c.connamespace
     where c.contype = 'f' and n.nspname in ('public', 'auth', 'storage')
     group by c.oid, c.conrelid, c.confrelid`);
  const broken = [];
  for (const key of rows) {
    const filled = key.child_columns.map(name => `x.${quote(name)} is not null`).join(' and ');
    const match = key.child_columns.map((name, i) => `p.${quote(key.parent_columns[i])} = x.${quote(name)}`).join(' and ');
    const { n } = await one(tx, `select count(*)::int as n from ${key.child} x where ${filled} and not exists (select 1 from ${key.parent} p where ${match})`);
    if (n) broken.push(`${key.child} → ${key.parent}: ${n} dòng`);
  }
  if (broken.length) stop(`Có dòng trỏ tới dữ liệu không tồn tại, không lưu gì: ${broken.join('; ')}`);
}

// Số tự tăng phải đi tiếp sau số đã dùng ở nguồn.
async function moveSequences(from, to, items) {
  for (const { name, columns } of items) {
    for (const column of columns) {
      const { sequence } = await one(to, 'select pg_get_serial_sequence($1, $2) as sequence', [name, column.name]);
      if (!sequence) continue;
      const old = (await one(from, 'select pg_get_serial_sequence($1, $2) as sequence', [name, column.name])).sequence;
      const used = old ? (await one(from, `select case when is_called then last_value end::text as n from ${old}`)).n : null;
      const highest = (await one(to, `select max(${quote(column.name)})::text as n from ${table(name)}`)).n;
      const next = [used, highest].filter(Boolean).map(BigInt).reduce((a, b) => (a > b ? a : b), 0n);
      if (next > 0n) await to.query('select setval($1::regclass, $2::bigint, true)', [sequence, String(next)]);
    }
  }
}

async function copyRows(source, target, { includeDocs, overwrite, sourceId, log }) {
  return source.transaction(async from => {
    const info = await describeSource(from, includeDocs);
    await prepareTarget(target);
    return target.transaction(async to => {
      await sameTextFormat(to);
      const previous = await one(to, 'select source, include_docs, summary, done_at::text from ipu_server.transfer');
      if (previous && !overwrite) {
        if (previous.source !== sourceId) stop('Đích đã nhận dữ liệu từ một nguồn khác. Muốn thay toàn bộ thì thêm --ghi-de.');
        if (previous.include_docs !== includeDocs) stop('Lần chép trước chọn khác về tài liệu giáo viên. Muốn chép lại thì thêm --ghi-de.');
        log(`Dữ liệu đã chép lúc ${previous.done_at}, không chép lại. Chỉ tải tiếp các tệp còn thiếu. (Muốn lấy bản mới nhất: thêm --ghi-de.)`);
        const present = await columnsOf(to);
        const missingTables = inScope(info.columns, includeDocs).filter(name => !present.has(name));
        const changed = Object.entries(info.tables).filter(([name, n]) => (previous.summary[name] ?? 0) !== n && !missingTables.includes(name)).map(([name]) => name);
        return { ...info, rowsCopied: false, changed, missingTables };
      }

      const columns = await columnsOf(to);
      if (!overwrite) {
        const used = [];
        for (const name of inScope(columns, true)) {
          if (!SEEDED.has(name) && (await one(to, `select exists (select 1 from ${table(name)}) as used`)).used) used.push(name);
        }
        if (used.length) stop(`Đích đã có dữ liệu (${used.join(', ')}). Không ghi đè. Muốn XOÁ dữ liệu đích và chép lại thì thêm --ghi-de.`);
      }
      const names = inScope(info.columns, includeDocs);
      const missingTables = names.filter(name => !columns.has(name));
      const items = names.filter(name => columns.has(name)).map(name => plan(name, info.columns.get(name), columns.get(name)));

      // Tắt trigger (kể cả khoá ngoại) trong giao dịch này: giữ nguyên ngày cập nhật, không sinh lại lịch sử.
      await to.query('set local session_replication_role = replica');
      if (overwrite) {
        for (const name of inScope(columns, true)) if (name !== 'storage.buckets') await to.query(`delete from ${table(name)}`);
        await to.query('delete from ipu_server.sessions');
      } else await to.query('delete from public.task_type_catalog');

      for (const item of items) {
        log(`Chép ${item.name}: ${info.tables[item.name]} dòng`);
        await copyTable(from, to, item, only(item.name, includeDocs));
      }
      // Tên tệp trên đĩa suy ra từ phiên bản tệp ở nguồn: chạy lại thì trùng tên, tệp đã thay thì đổi tên.
      const { rows: objects } = await to.query(`select id::text, coalesce(metadata ->> 'eTag', updated_at::text) as version, metadata ->> 'size' as size from storage.objects`);
      for (const object of objects) {
        const hex = createHash('sha256').update(`${object.id}|${object.version}|${object.size}`).digest('hex');
        const blob = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
        await to.query(`update storage.objects set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('blob', $2::text) where id = $1`, [object.id, blob]);
      }

      log('Đối chiếu số dòng và nội dung...');
      const different = [];
      for (const item of items) {
        if (item.name === 'storage.buckets') continue;
        const a = await fingerprint(from, item, item.read, only(item.name, includeDocs));
        const b = await fingerprint(to, item, item.columns.map(c => quote(c.name)), '');
        if (a.n !== b.n || a.hash !== b.hash) different.push(`${item.name} (nguồn ${a.n}, đích ${b.n})`);
      }
      if (different.length) stop(`Đối chiếu không khớp, không lưu gì: ${different.join('; ')}`);
      await checkForeignKeys(to);
      await moveSequences(from, to, items);
      await to.query('update ipu_server.changes set version = version + 1');
      await to.query('delete from ipu_server.transfer');
      await to.query('insert into ipu_server.transfer (source, include_docs, summary) values ($1, $2, $3::jsonb)', [sourceId, includeDocs, JSON.stringify(info.tables)]);
      return { ...info, rowsCopied: true, changed: [], missingTables };
    });
  });
}

const sizeOf = file => stat(file).then(info => info.size, () => null);

async function copyFiles(target, { download, filesDir, includeDocs, log }) {
  const { rows } = await target.query(`select bucket_id, name, metadata ->> 'blob' as blob, metadata ->> 'size' as size
    from storage.objects ${only('storage.objects', includeDocs)} order by bucket_id, name`);
  const result = { expected: rows.length, ok: 0, bytes: 0, problems: [] };
  let done = 0;
  for (const row of rows) {
    const label = `${row.bucket_id}/${row.name}`;
    const expected = row.size === null ? null : Number(row.size);
    try {
      if (!/^[a-z0-9-]+$/.test(row.bucket_id) || !/^[0-9a-f-]{36}$/.test(row.blob || '')) throw new Error('thông tin tệp không hợp lệ');
      const folder = join(filesDir, row.bucket_id);
      const file = join(folder, row.blob);
      let size = await sizeOf(file);
      if (size === null || (expected !== null && size !== expected)) {
        await mkdir(folder, { recursive: true });
        const part = `${file}.part`;
        try {
          await pipeline(Readable.fromWeb(await download(row.bucket_id, row.name)), createWriteStream(part));
          size = await sizeOf(part);
          if (expected !== null && size !== expected) throw new Error(`dung lượng không khớp (cần ${expected}, nhận ${size} byte)`);
          await rename(part, file);
        } finally {
          await rm(part, { force: true });
        }
      }
      result.ok += 1;
      result.bytes += size;
    } catch (error) {
      result.problems.push(`${label}: ${error.message}`);
      log(`LỖI tệp ${label}: ${error.message}`);
    }
    if (++done % 50 === 0) log(`Đã xử lý ${done}/${rows.length} tệp`);
  }
  return result;
}

// `source`, `target`: { query, exec, transaction } như PGlite hoặc singleConnection. `download(bucket, name)` trả luồng web.
export async function transfer({ source, target, download, filesDir, sourceId = '', preview = false, overwrite = false, includeTeacherDocs: includeDocs = false, log = console.log }) {
  if (preview) {
    const { columns, ...info } = await source.transaction(tx => describeSource(tx, includeDocs));
    return { ok: true, ...info };
  }
  const { columns, ...rows } = await copyRows(source, target, { includeDocs, overwrite, sourceId, log });
  const files = await copyFiles(target, { download, filesDir, includeDocs, log });
  return { ok: !files.problems.length, ...rows, files };
}

export function supabaseDownloader(projectUrl, key, fetcher = fetch) {
  const url = new URL(projectUrl);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) stop('SOURCE_URL phải bắt đầu bằng https://');
  return async (bucket, name) => {
    const parts = name.split('/');
    if (parts.some(part => !part || part === '.' || part === '..')) throw new Error('Tên tệp không hợp lệ');
    const response = await fetcher(`${url.origin}/storage/v1/object/${encodeURIComponent(bucket)}/${parts.map(encodeURIComponent).join('/')}`,
      { method: 'GET', headers: { apikey: key, Authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(15 * 60_000) });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`nguồn trả lỗi HTTP ${response.status}`);
    }
    return response.body;
  };
}

const KEYS = ['SOURCE_DATABASE_URL', 'SOURCE_URL', 'SOURCE_SERVICE_KEY', 'SOURCE_CA_FILE', 'DATABASE_URL', 'FILES_DIR'];
const DEFAULT_CONFIG = fileURLToPath(new URL('./chuyen-du-lieu.env', import.meta.url));

// Biến môi trường được ưu tiên hơn tệp cấu hình.
export async function readConfig(file, env) {
  let text = '';
  try {
    text = await readFile(file || DEFAULT_CONFIG, 'utf8');
  } catch (error) {
    if (file || error.code !== 'ENOENT') stop(`Không đọc được tệp cấu hình ${file || DEFAULT_CONFIG}`);
  }
  const config = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) config[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  for (const key of KEYS) if (env[key]) config[key] = env[key];
  return config;
}

// Không để khoá hay mật khẩu lọt ra màn hình, kể cả qua thông báo lỗi.
function hideSecrets(config) {
  const secrets = [config.SOURCE_SERVICE_KEY, config.SOURCE_DATABASE_URL, config.DATABASE_URL];
  for (const url of [config.SOURCE_DATABASE_URL, config.DATABASE_URL]) {
    const password = /\/\/[^:/]*:(.*)@/.exec(url || '')?.[1];
    if (password) secrets.push(password);
    try { secrets.push(decodeURIComponent(password || '')); } catch { /* giữ dạng gốc */ }
  }
  return text => secrets.filter(Boolean).reduce((result, secret) => result.replaceAll(secret, '***'), String(text));
}

// Một kết nối PostgreSQL thật. Nguồn ở xa luôn dùng TLS có kiểm chứng chỉ.
async function connectPostgres(connectionString, { verify, caFile } = {}) {
  const { default: pg } = await import('pg').catch(() => stop('Chưa cài thư viện: chạy "npm install" trong thư mục server.'));
  const options = { connectionString, connectionTimeoutMillis: 20_000 };
  if (verify) {
    const url = new URL(connectionString);
    for (const name of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) url.searchParams.delete(name);
    options.connectionString = url.href;
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) options.ssl = caFile ? { ca: await readFile(caFile, 'utf8') } : true;
  }
  const client = new pg.Client(options);
  client.on('error', () => {});
  await client.connect();
  return Object.assign(singleConnection(client), { close: () => client.end() });
}

const FLAGS = { '--xem-truoc': 'preview', '--ghi-de': 'overwrite', '--ke-ca-tai-lieu-gv': 'includeTeacherDocs' };
const megabytes = bytes => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export async function main(args, env, { print = console.log, connect = connectPostgres } = {}) {
  const options = {};
  let configFile, hide = String;
  const opened = [];
  try {
    for (let i = 0; i < args.length; i += 1) {
      if (FLAGS[args[i]]) options[FLAGS[args[i]]] = true;
      else if (args[i] === '--cau-hinh' && args[i + 1]) configFile = args[++i];
      else stop(`Không hiểu tuỳ chọn "${args[i]}". Dùng được: ${Object.keys(FLAGS).join(', ')}, --cau-hinh <tệp>.`);
    }
    const config = await readConfig(configFile, env);
    hide = hideSecrets(config);
    const needed = options.preview ? ['SOURCE_DATABASE_URL'] : ['SOURCE_DATABASE_URL', 'SOURCE_URL', 'SOURCE_SERVICE_KEY', 'DATABASE_URL', 'FILES_DIR'];
    const missing = needed.filter(key => !config[key]);
    if (missing.length) stop(`Thiếu cấu hình: ${missing.join(', ')}.`);

    const open = async (url, extra) => { const db = await connect(url, extra); opened.push(db); return db; };
    const source = await open(config.SOURCE_DATABASE_URL, { verify: true, caFile: config.SOURCE_CA_FILE });
    const job = { ...options, source, log: line => print(hide(line)) };
    if (!options.preview) {
      job.download = supabaseDownloader(config.SOURCE_URL, config.SOURCE_SERVICE_KEY);
      job.sourceId = new URL(config.SOURCE_URL).host;
      job.filesDir = config.FILES_DIR;
      job.target = await open(config.DATABASE_URL);
    }
    const report = await transfer(job);

    print('--- KẾT QUẢ ---');
    // Chạy lại thì không chép dòng: đừng in số dòng của nguồn như số đã chép.
    if (report.rowsCopied !== false) for (const [name, n] of Object.entries(report.tables)) if (n) print(`  ${name}: ${n} dòng`);
    print(`Mật khẩu không bắt đầu bằng "$2a$": ${report.otherPasswords}. Tài khoản không có mật khẩu: ${report.emptyPasswords}.`);
    if (options.preview) {
      print(`Tệp ở nguồn: ${report.files.count}, ${megabytes(report.files.bytes)}. Chưa chép gì.`);
      return 0;
    }
    if (report.missingTables.length) print(`KHÔNG chép (máy chủ mới không có bảng này): ${report.missingTables.join(', ')}`);
    print(`Tệp: ${report.files.ok}/${report.files.expected} đủ dung lượng, ${megabytes(report.files.bytes)}.`);
    const lost = report.missingTables.filter(name => report.tables[name]).map(name => `${name} (${report.tables[name]} dòng)`);
    if (!report.ok) print(`CHƯA XONG: ${report.files.problems.length} tệp lỗi (liệt kê ở trên). Chạy lại lệnh này để tải tiếp.`);
    if (report.changed.length) print(`CHƯA KHỚP: từ lần chép trước nguồn đã đổi số dòng ở: ${report.changed.join(', ')}. Muốn lấy bản mới nhất thì thêm --ghi-de.`);
    if (lost.length) print(`CHƯA ĐỦ: nguồn có dữ liệu ở bảng máy chủ mới không có, đã KHÔNG chép: ${lost.join(', ')}.`);
    if (!report.ok || report.changed.length || lost.length) return 1;
    print(report.rowsCopied ? 'XONG. Số dòng, số tệp và dung lượng đã khớp.'
      : 'XONG phần tệp. Dòng dữ liệu không chép lại và không đối chiếu lại (mới so thấy số dòng ở nguồn không đổi).');
    return 0;
  } catch (error) {
    // Không in chi tiết dòng dữ liệu (error.detail).
    const where = error.table ? ` (bảng ${error.table})` : '';
    print(hide(`LỖI: ${error.message}${where}`));
    if (/self[- ]signed|certificate/i.test(error.message)) print('Hãy tải chứng chỉ CA trong trang Database của Supabase và đặt SOURCE_CA_FILE.');
    return 1;
  } finally {
    for (const db of opened) await db.close?.().catch(() => {});
  }
}
