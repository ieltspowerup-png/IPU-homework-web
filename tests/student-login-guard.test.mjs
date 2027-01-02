// Runs the real ipu-student-login Edge Function in Node (which strips the
// TypeScript types), with Deno and the Supabase client replaced by stand-ins.
// Staff provisioning must never touch an account that belongs to staff.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

const source = await readFile(new URL('../supabase/functions/ipu-student-login/index.ts', import.meta.url), 'utf8');
const clientImport = /^import \{ createClient.*$/m;
assert.match(source, clientImport);
const directory = await mkdtemp(join(tmpdir(), 'ipu-student-login-'));
const file = join(directory, 'index.ts');
await writeFile(file, source.replace(clientImport, 'const createClient = (...args: unknown[]) => (globalThis as any).createFakeClient(...args);'));

let handler;
globalThis.Deno = {
  env: { get: name => ({ SUPABASE_URL: 'http://supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'service' })[name] },
  serve: fn => { handler = fn; },
};
await import(pathToFileURL(file).href);

const email = 'hv-a@login.ipu.vn';

// `linked` is students.account_id; `users` are the Auth users; `roles` maps id → roles.
async function provision({ linked = null, users = [], roles = {}, rebuild = false }) {
  const writes = [];
  const table = name => {
    const filters = {};
    const query = {
      select: () => query,
      eq: (column, value) => { filters[column] = value; return query; },
      maybeSingle: async () => ({ data: { student_id: 'HV-A', full_name: 'Học viên A', account_id: linked }, error: null }),
      upsert: async row => { writes.push(`upsert ${name} ${row.id || row.account_id}`); return { error: null }; },
      update: row => ({ eq: async () => { writes.push(`update ${name} ${row.account_id}`); return { error: null }; } }),
      then: (resolve, reject) => Promise.resolve({
        data: (roles[filters.account_id] || []).map(role => ({ role })), error: null,
      }).then(resolve, reject),
    };
    return query;
  };
  globalThis.createFakeClient = () => ({
    from: table,
    auth: {
      getUser: async () => ({ data: { user: { id: 'advisor-id' } }, error: null }),
      admin: {
        listUsers: async () => ({ data: { users }, error: null }),
        updateUserById: async id => { writes.push(`password ${id}`); return { error: null }; },
        deleteUser: async id => { writes.push(`delete ${id}`); return { error: null }; },
        createUser: async () => { writes.push('create'); return { data: { user: { id: 'new-id' } }, error: null }; },
      },
    },
  });
  const response = await handler(new Request('http://supabase.test/functions/v1/ipu-student-login', {
    method: 'POST', headers: { Authorization: 'Bearer token' },
    body: JSON.stringify({ studentId: 'HV-A', password: 'mat-khau-moi', rebuild }),
  }));
  return { status: response.status, body: await response.json(), writes };
}

const advisor = { 'advisor-id': ['advisor'] };

for (const role of ['superintendent', 'advisor', 'teacher', 'academic']) {
  for (const rebuild of [false, true]) {
    test(`a record linked to a ${role} account is refused (rebuild: ${rebuild})`, async () => {
      const result = await provision({ linked: 'staff-id', roles: { ...advisor, 'staff-id': [role] }, rebuild });
      assert.equal(result.status, 409);
      assert.match(result.body.error, /nhân sự/);
      assert.deepEqual(result.writes, []);
    });
  }
}

test('an account that is both learner and staff is refused', async () => {
  const result = await provision({ linked: 'staff-id', roles: { ...advisor, 'staff-id': ['student', 'teacher'] } });
  assert.equal(result.status, 409);
  assert.deepEqual(result.writes, []);
});

for (const linked of [null, 'student-id']) {
  test(`a staff owner of the student email is refused (linked: ${linked})`, async () => {
    const result = await provision({
      linked, users: [{ id: 'staff-id', email }], rebuild: true,
      roles: { ...advisor, 'staff-id': ['teacher'], 'student-id': ['student'] },
    });
    assert.equal(result.status, 409);
    assert.deepEqual(result.writes, []);
  });
}

test('a normal learner account still gets a new password', async () => {
  const result = await provision({ linked: 'student-id', users: [{ id: 'student-id', email }], roles: { ...advisor, 'student-id': ['student'] } });
  assert.equal(result.status, 200);
  assert.equal(result.writes[0], 'password student-id');
});

test('a learner without a login still gets one', async () => {
  const result = await provision({ roles: advisor });
  assert.equal(result.status, 200);
  assert.equal(result.writes[0], 'create');
});

test('an orphan account without roles is reused', async () => {
  const result = await provision({ users: [{ id: 'orphan-id', email }], roles: advisor });
  assert.equal(result.status, 200);
  assert.equal(result.writes[0], 'password orphan-id');
});
