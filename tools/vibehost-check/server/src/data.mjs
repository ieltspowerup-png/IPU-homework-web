// Đọc ghi bảng và gọi hàm, thay cho PostgREST. Quyền do RLS quyết định: mọi câu lệnh chạy trong asUser().
// Tên bảng, cột, hàm chỉ được dùng nếu có trong danh mục của schema public; giá trị luôn đi bằng tham số.
// JSON do Postgres tự tạo (json_agg) nên ngày giờ, số, jsonb cùng dạng với Supabase.

export class DataError extends Error {
  constructor(message, code = 'IPU400') { super(message); this.code = code; }
}
const bad = message => { throw new DataError(message); };
const quote = name => `"${name.replaceAll('"', '""')}"`;
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const table = name => `public.${quote(name)}`;

async function loadCatalog(query) {
  const tables = new Map();
  const ensure = name => tables.get(name) || tables.set(name, { columns: new Set(), primaryKey: [], children: new Map() }).get(name);
  for (const row of (await query(`select c.relname as t, a.attname as col from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v') order by c.relname, a.attnum`)).rows) ensure(row.t).columns.add(row.col);
  for (const row of (await query(`select c.relname as t, a.attname as col from pg_index i
      join pg_class c on c.oid = i.indrelid join pg_attribute a on a.attrelid = c.oid and a.attnum = any(i.indkey)
     where i.indisprimary and c.relnamespace = 'public'::regnamespace`)).rows) ensure(row.t).primaryKey.push(row.col);
  // Khoá ngoại một cột, để đọc lồng kiểu accounts(..., account_roles(role)).
  for (const row of (await query(`select child.relname as child, parent.relname as parent, ca.attname as child_col, pa.attname as parent_col
      from pg_constraint k join pg_class child on child.oid = k.conrelid join pg_class parent on parent.oid = k.confrelid
      join pg_attribute ca on ca.attrelid = k.conrelid and ca.attnum = k.conkey[1]
      join pg_attribute pa on pa.attrelid = k.confrelid and pa.attnum = k.confkey[1]
     where k.contype = 'f' and cardinality(k.conkey) = 1
       and child.relnamespace = 'public'::regnamespace and parent.relnamespace = 'public'::regnamespace`)).rows) {
    const list = ensure(row.parent).children.get(row.child) || [];
    list.push({ childColumn: row.child_col, parentColumn: row.parent_col });
    ensure(row.parent).children.set(row.child, list);
  }
  // Bỏ hàm của extension (crypt, gen_salt...): Supabase để chúng ngoài public.
  const functions = new Map();
  for (const row of (await query(`select p.proname as name, p.proretset as is_set, t.typname as returns,
        (t.typtype = 'c' or t.typname = 'record') as composite, p.pronargdefaults as defaults,
        coalesce((select json_agg(json_build_object('name', p.proargnames[i], 'type', format_type(p.proargtypes[i - 1], null)) order by i)
                    from generate_series(1, p.pronargs) i), '[]') as args
      from pg_proc p join pg_type t on t.oid = p.prorettype
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and t.typname <> 'trigger'
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')`)).rows) {
    functions.set(row.name, [...(functions.get(row.name) || []), row]);
  }
  return { tables, functions };
}

function column(info, name) {
  if (typeof name !== 'string' || !info.columns.has(name)) bad(`Không có cột "${name}".`);
  return quote(name);
}

// "id, name, con(a,b)" → danh sách biểu thức select trên bí danh `x`.
function selectList(catalog, name, columns) {
  const info = catalog.tables.get(name);
  if (typeof columns !== 'string' || columns.length > 2000) bad('Danh sách cột không hợp lệ.');
  const parts = columns.match(/[^,()]+(\([^()]*\))?/g)?.map(part => part.trim()).filter(Boolean) || [];
  if (!parts.length) bad('Danh sách cột không hợp lệ.');
  return parts.map(part => {
    if (part === '*') return 'x.*';
    const embed = /^([a-z0-9_]+)\s*\(([^()]*)\)$/.exec(part);
    if (!embed) return `x.${column(info, part)}`;
    const [, child, childColumns] = embed;
    const keys = info.children.get(child);
    if (keys?.length !== 1) bad(`Không đọc lồng được "${child}".`);
    const childInfo = catalog.tables.get(child);
    const inner = childColumns.split(',').map(item => item.trim()).map(item => (item === '*' ? 'c.*' : `c.${column(childInfo, item)}`)).join(', ');
    return `(select coalesce(json_agg(e), '[]') from (select ${inner} from ${table(child)} c where c.${quote(keys[0].childColumn)} = x.${quote(keys[0].parentColumn)}) e) as ${quote(child)}`;
  }).join(', ');
}

function filters(info, { where, whereIn }, values, alias) {
  const clauses = [];
  for (const [list, build] of [[where, (col, n) => `${col} = $${n}`], [whereIn, (col, n) => `${col} = any($${n})`]]) {
    if (list === undefined) continue;
    if (!plainObject(list)) bad('Điều kiện không hợp lệ.');
    for (const [name, value] of Object.entries(list)) {
      if (list === whereIn ? !Array.isArray(value) : value === undefined || (value !== null && typeof value === 'object')) bad('Điều kiện không hợp lệ.');
      values.push(value);
      clauses.push(build(`${alias}.${column(info, name)}`, values.length));
    }
  }
  return clauses.length ? ` where ${clauses.join(' and ')}` : '';
}

function tail(info, { order, limit, offset }) {
  let sql = '';
  if (order !== undefined) {
    const [name, options] = Array.isArray(order) ? order : bad('Thứ tự không hợp lệ.');
    sql += ` order by x.${column(info, name)} ${options?.ascending === false ? 'desc' : 'asc'}`;
  }
  if (limit !== undefined) {
    if (!Number.isInteger(limit) || limit < 0) bad('Giới hạn không hợp lệ.');
    sql += ` limit ${limit}`;
  }
  if (offset !== undefined) {
    if (!Number.isInteger(offset) || offset < 0) bad('Vị trí bắt đầu không hợp lệ.');
    sql += ` offset ${offset}`;
  }
  return sql;
}

function shaped(rows, one) {
  if (one === undefined) return rows;
  if (rows.length === 1) return rows[0];
  if (one === 'maybeSingle' && !rows.length) return null;
  throw new DataError('JSON object requested, multiple (or no) rows returned', 'PGRST116');
}

async function write(query, catalog, request) {
  const { op, table: name, values: input, returning, one, onConflict } = request;
  const info = catalog.tables.get(name);
  const params = [];
  let statement;
  if (op === 'delete') {
    const condition = filters(info, request, params, 't');
    if (!condition) bad('Xoá phải có điều kiện.');
    statement = `delete from ${table(name)} t${condition}`;
  } else {
    const rows = Array.isArray(input) ? input : [input];
    if (!rows.length || !rows.every(plainObject) || (op === 'update' && Array.isArray(input))) bad('Dữ liệu ghi không hợp lệ.');
    const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
    if (!keys.length) bad('Dữ liệu ghi không hợp lệ.');
    const list = keys.map(key => column(info, key)).join(', ');
    // Postgres tự đổi JSON sang đúng kiểu từng cột (jsonb, mảng, enum, ngày giờ).
    if (op === 'update') {
      params.push(JSON.stringify(input));
      const condition = filters(info, request, params, 't');
      if (!condition) bad('Sửa phải có điều kiện.');
      statement = `update ${table(name)} t set (${list}) = (select ${list} from json_populate_record(null::${table(name)}, $1::json))${condition}`;
    } else {
      params.push(JSON.stringify(rows));
      statement = `insert into ${table(name)} as t (${list}) select ${list} from json_populate_recordset(null::${table(name)}, $1::json)`;
      if (op === 'upsert') {
        const target = onConflict === undefined ? info.primaryKey : String(onConflict).split(',').map(item => item.trim());
        if (!target.length) bad('Không xác định được khoá để ghi đè.');
        const updates = keys.filter(key => !target.includes(key)).map(key => `${quote(key)} = excluded.${quote(key)}`);
        statement += ` on conflict (${target.map(key => column(info, key)).join(', ')}) ${updates.length ? `do update set ${updates.join(', ')}` : 'do nothing'}`;
      }
    }
  }
  if (!returning) {
    await query(statement, params);
    return null;
  }
  const picked = selectList(catalog, name, returning === true ? '*' : returning);
  const result = await query(`with w as (${statement} returning t.*) select coalesce(json_agg(r), '[]') as data from (select ${picked} from w x) r`, params);
  return shaped(result.rows[0].data, one);
}

async function rpc(query, catalog, { fn, args = {} }) {
  if (!plainObject(args)) bad('Tham số không hợp lệ.');
  const names = Object.keys(args);
  const matches = (catalog.functions.get(fn) || []).filter(item =>
    names.every(name => item.args.some(arg => arg.name === name))
    && item.args.slice(0, item.args.length - item.defaults).every(arg => names.includes(arg.name)));
  if (matches.length !== 1) throw new DataError(`Không tìm thấy hàm "${fn}" với tham số đã gửi.`, 'PGRST202');
  const [target] = matches;
  const used = target.args.filter(arg => names.includes(arg.name));
  const call = `public.${quote(fn)}(${used.map(arg => `${quote(arg.name)} => a.${quote(arg.name)}`).join(', ')})`;
  const source = used.length ? `json_to_record($1::json) as a(${used.map(arg => `${quote(arg.name)} ${arg.type}`).join(', ')})` : '';
  const params = used.length ? [JSON.stringify(args)] : [];
  if (target.returns === 'void') {
    await query(`select ${call}${source && ` from ${source}`}`, params);
    return null;
  }
  if (target.is_set || target.composite) {
    const { rows } = await query(`select coalesce(json_agg(f), '[]') as data from ${source && `${source}, lateral `}${call} as f`, params);
    return target.is_set ? rows[0].data : rows[0].data[0] ?? null;
  }
  const { rows } = await query(`select to_json(${call}) as data${source && ` from ${source}`}`, params);
  return rows[0].data;
}

// Trường lạ thì báo lỗi, không lặng lẽ bỏ qua (bỏ qua một điều kiện là đọc hay xoá nhiều hơn ý muốn).
const FIELDS = new Set(['op', 'table', 'columns', 'where', 'whereIn', 'order', 'limit', 'offset', 'returning', 'one', 'values', 'onConflict', 'fn', 'args']);

export function createData() {
  let catalog; // cấu trúc database chỉ đổi khi khởi động lại (migration chạy trước đó)
  return async function run(tx, request) {
    const query = (sql, params) => tx.query(sql, params);
    const unknown = Object.keys(request).find(key => !FIELDS.has(key));
    if (unknown) bad(`Yêu cầu có trường lạ "${unknown}".`);
    catalog ||= await loadCatalog(query);
    if (request.op === 'rpc') return rpc(query, catalog, request);
    const info = catalog.tables.get(request.table);
    if (!info) bad(`Không có bảng "${request.table}".`);
    if (request.one !== undefined && request.one !== 'single' && request.one !== 'maybeSingle') bad('Yêu cầu không hợp lệ.');
    if (['insert', 'update', 'upsert', 'delete'].includes(request.op)) return write(query, catalog, request);
    if (request.op !== 'select') bad('Yêu cầu không hợp lệ.');
    const params = [];
    const inner = `select ${selectList(catalog, request.table, request.columns ?? '*')} from ${table(request.table)} x${filters(info, request, params, 'x')}${tail(info, request)}`;
    const { rows } = await query(`select coalesce(json_agg(r), '[]') as data from (${inner}) r`, params);
    return shaped(rows[0].data, request.one);
  };
}
