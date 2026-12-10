import assert from 'node:assert/strict';
import test from 'node:test';
import { createSignedUrlMap, readRowsIncrementally } from '../public/app/src/supabase-auth.js';

test('bulk signing deduplicates asset paths and preserves their URLs', async () => {
  const calls = [];
  const storage = {
    from(bucket) {
      return {
        async createSignedUrls(paths, expiresIn) {
          calls.push({ bucket, paths, expiresIn });
          return { data: paths.map(path => ({ path, signedUrl: `signed:${bucket}:${path}` })), error: null };
        },
      };
    },
  };

  const urls = await createSignedUrlMap(storage, 'private-assets', ['one.png', 'one.png', '', null, 'two.png']);

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { bucket: 'private-assets', paths: ['one.png', 'two.png'], expiresIn: 3600 });
  assert.equal(urls.get('one.png'), 'signed:private-assets:one.png');
  assert.equal(urls.get('two.png'), 'signed:private-assets:two.png');
});

test('bulk signing chunks large lists to bounded requests', async () => {
  const callSizes = [];
  const storage = {
    from() {
      return {
        async createSignedUrls(paths) {
          callSizes.push(paths.length);
          return { data: paths.map(path => ({ path, signedUrl: `signed:${path}` })), error: null };
        },
      };
    },
  };

  const urls = await createSignedUrlMap(storage, 'private-assets', Array.from({ length: 205 }, (_, index) => `file-${index}`));

  assert.deepEqual(callSizes, [100, 100, 5]);
  assert.equal(urls.size, 205);
});

test('bulk signing falls back to individual signing if bulk signing errors', async () => {
  const calls = { batch: 0, single: 0 };
  const storage = {
    from() {
      return {
        async createSignedUrls() {
          calls.batch += 1;
          return { data: null, error: new Error('bulk not supported') };
        },
        async createSignedUrl(path) {
          calls.single += 1;
          return { data: { signedUrl: `single:${path}` }, error: null };
        },
      };
    },
  };

  const urls = await createSignedUrlMap(storage, 'private-assets', ['one.png', 'two.png']);

  assert.deepEqual(calls, { batch: 1, single: 2 });
  assert.equal(urls.get('one.png'), 'single:one.png');
});

test('signed URLs are reused across realtime refresh snapshots until near expiry', async () => {
  let calls = 0;
  const cache = new Map();
  const storage = {
    from() {
      return {
        async createSignedUrls(paths) {
          calls += 1;
          return { data: paths.map(path => ({ path, signedUrl: `signed:${path}` })), error: null };
        },
      };
    },
  };

  const first = await createSignedUrlMap(storage, 'private-assets', ['essay.png'], 3600, cache);
  const second = await createSignedUrlMap(storage, 'private-assets', ['essay.png'], 3600, cache);

  assert.equal(calls, 1);
  assert.equal(first.get('essay.png'), second.get('essay.png'));
});


// Fake PostgREST client that records every request and the rows it returns.
function fakeTaskClient(rowsRef, log) {
  return {
    from(table) {
      return {
        select(columns) {
          const run = async ids => {
            log.push({ table, columns, ids: ids || null });
            const rows = rowsRef.rows.filter(row => !ids || ids.includes(row.id));
            const picked = columns === '*' ? rows : rows.map(row => Object.fromEntries(columns.split(',').map(key => [key, row[key]])));
            return { data: picked, error: null };
          };
          // Lazy: nothing is requested until the query is awaited, like PostgREST.
          return {
            in: (_column, ids) => ({ then: (resolve, reject) => run(ids).then(resolve, reject) }),
            then: (resolve, reject) => run(null).then(resolve, reject),
          };
        },
      };
    },
  };
}

test('incremental reader downloads everything first, then only changed rows', async () => {
  const rowsRef = { rows: [
    { id: 'a', updated_at: '1', instructions_html: 'long A' },
    { id: 'b', updated_at: '1', instructions_html: 'long B' },
    { id: 'c', updated_at: '1', instructions_html: 'long C' },
  ] };
  const log = [];
  const cache = new Map();
  const client = fakeTaskClient(rowsRef, log);

  const first = await readRowsIncrementally(client, 'class_tasks', cache);
  assert.equal(first.length, 3);
  assert.deepEqual(log.map(item => item.columns), ['*']);

  log.length = 0;
  const unchanged = await readRowsIncrementally(client, 'class_tasks', cache);
  assert.deepEqual(unchanged.map(row => row.id), ['a', 'b', 'c']);
  assert.deepEqual(log.map(item => item.columns), ['id,updated_at'], 'an unchanged refresh reads only the light index');

  log.length = 0;
  rowsRef.rows[1] = { id: 'b', updated_at: '2', instructions_html: 'edited B' };
  rowsRef.rows.push({ id: 'd', updated_at: '1', instructions_html: 'new D' });
  const changed = await readRowsIncrementally(client, 'class_tasks', cache);
  assert.deepEqual(changed.map(row => row.id), ['a', 'b', 'c', 'd']);
  assert.equal(changed.find(row => row.id === 'b').instructions_html, 'edited B');
  assert.deepEqual(log.map(item => item.columns), ['id,updated_at', '*']);
  assert.deepEqual(log[1].ids.sort(), ['b', 'd'], 'only the edited and the new row are downloaded');
});

test('incremental reader drops rows that were deleted or are no longer visible', async () => {
  const rowsRef = { rows: [{ id: 'a', updated_at: '1' }, { id: 'b', updated_at: '1' }] };
  const log = [];
  const cache = new Map();
  const client = fakeTaskClient(rowsRef, log);
  await readRowsIncrementally(client, 'curriculum_tasks', cache);
  rowsRef.rows = rowsRef.rows.filter(row => row.id !== 'a');
  const after = await readRowsIncrementally(client, 'curriculum_tasks', cache);
  assert.deepEqual(after.map(row => row.id), ['b']);
  assert.equal(cache.has('a'), false);
});

test('incremental reader falls back to a full read when the light index fails', async () => {
  const rowsRef = { rows: [{ id: 'a', updated_at: '1' }] };
  const log = [];
  const cache = new Map();
  const base = fakeTaskClient(rowsRef, log);
  await readRowsIncrementally(base, 'class_tasks', cache);
  const failingIndex = { from: table => ({ select: columns => {
    if (columns === 'id,updated_at') return Promise.resolve({ data: null, error: { message: 'boom' } });
    return base.from(table).select(columns);
  } }) };
  log.length = 0;
  const rows = await readRowsIncrementally(failingIndex, 'class_tasks', cache);
  assert.deepEqual(rows.map(row => row.id), ['a']);
  assert.deepEqual(log.map(item => item.columns), ['*']);
});

test("draft autosave Realtime events are ignored; submits and teacher actions are not", async () => {
  const { isDraftAutosaveEvent } = await import("../public/app/src/supabase-auth.js");
  const now = Date.parse("2026-12-04T10:00:30Z");
  const t = "2026-12-04T10:00:20Z";
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "UPDATE", new: { last_edited_at: t, submitted_at: null } }, now), true);
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "UPDATE", new: { last_edited_at: t, submitted_at: "2026-12-01T00:00:00Z" } }, now), true);
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "UPDATE", new: { last_edited_at: t, submitted_at: t } }, now), false);
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "UPDATE", new: { last_edited_at: t, self_completed_at: t } }, now), false);
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "UPDATE", new: { last_edited_at: "2026-12-03T00:00:00Z" } }, now), false);
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "INSERT", new: { status: "missing", submitted_at: null } }, now), true);
  assert.equal(isDraftAutosaveEvent({ table: "submission_versions", eventType: "INSERT", new: {} }, now), false);
  assert.equal(isDraftAutosaveEvent({ table: "submissions", eventType: "UPDATE", new: {} }, now), false);
});

test('reads past the 1000-row cap in stable pages; small tables stay one request', async () => {
  const { selectAllPages } = await import('../public/app/src/supabase-auth.js');
  const make = n => Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(5, '0') }));
  const clientFor = rows => { const log = []; return { log, from() { return { select() {
    const q = { _order: false, _range: null,
      order() { q._order = true; return q; },
      range(a, b) { q._range = [a, b]; return q; },
      then(resolve) { log.push(q._range ? 'page' : 'plain'); const src = q._order ? [...rows].sort((x, y) => x.id.localeCompare(y.id)) : rows; const out = q._range ? src.slice(q._range[0], q._range[1] + 1) : src.slice(0, 1000); return Promise.resolve({ data: out, error: null }).then(resolve); } };
    return q; } }; } }; };
  const small = clientFor(make(40));
  assert.equal((await selectAllPages(small, 't')).data.length, 40);
  assert.deepEqual(small.log, ['plain']);
  const big = clientFor(make(2350));
  const res = await selectAllPages(big, 't');
  assert.equal(res.data.length, 2350);
  assert.equal(new Set(res.data.map(r => r.id)).size, 2350);
  assert.deepEqual(big.log, ['plain', 'page', 'page', 'page']);
});

test('incremental reader applies a row filter to both the full read and the light index', async () => {
  const filters = [];
  const rows = [{ id: 'a', updated_at: '1', revision_id: 'r1' }, { id: 'b', updated_at: '1', revision_id: 'r2' }];
  const client = { from() { return { select(columns) {
    const run = ids => Promise.resolve({ data: rows.filter(row => !ids || ids.includes(row.id)).map(row => columns === '*' ? row : { id: row.id, updated_at: row.updated_at }), error: null });
    return { in: (column, values) => { filters.push(`${columns}:${column}`); const picked = rows.filter(row => values.includes(row[column])); return { then: (resolve, reject) => Promise.resolve({ data: picked.map(row => columns === '*' ? row : { id: row.id, updated_at: row.updated_at }), error: null }).then(resolve, reject) }; },
      then: (resolve, reject) => run(null).then(resolve, reject) };
  } }; } };
  const cache = new Map();
  const filter = query => query.in('revision_id', ['r1']);
  const first = await readRowsIncrementally(client, 'curriculum_tasks', cache, { filter });
  assert.deepEqual(first.map(row => row.id), ['a']);
  const again = await readRowsIncrementally(client, 'curriculum_tasks', cache, { filter });
  assert.deepEqual(again.map(row => row.id), ['a']);
  assert.deepEqual(filters, ['*:revision_id', 'id,updated_at:revision_id']);
});

test('a missing database function is recognised so the web can fall back', async () => {
  const { isMissingDatabaseFunction } = await import('../public/app/src/supabase-auth.js');
  assert.equal(isMissingDatabaseFunction({ code: 'PGRST202', message: 'Could not find the function' }), true);
  assert.equal(isMissingDatabaseFunction({ code: '42883' }), true);
  assert.equal(isMissingDatabaseFunction({ code: '22023', message: 'Link bài nộp không hợp lệ' }), false);
  assert.equal(isMissingDatabaseFunction(null), false);
});

test('extra submissions try the one-step RPC first and keep the two-step fallback', async () => {
  const { readFile } = await import('node:fs/promises');
  const prototype = await readFile(new URL('../public/app/src/prototype.js', import.meta.url), 'utf8');
  const start = prototype.indexOf("if(trigger.dataset.action==='submit-student-extra')");
  const handler = prototype.slice(start, prototype.indexOf("if(trigger.dataset.action==='select-notebook-session')", start));
  assert.ok(start > -1);
  assert.ok(handler.indexOf('authBridge.submitStudentExtraWork') < handler.indexOf('authBridge.createStudentExtraTask'));
  assert.match(handler, /if\(!submitted\)\{/);
});
