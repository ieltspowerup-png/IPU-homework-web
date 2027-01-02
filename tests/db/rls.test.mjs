// Row Level Security and SQL function tests, run against the real project
// migrations in PGlite (see supabase-harness.mjs). Each test acts as one
// signed-in person inside a transaction that is rolled back afterwards.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import { asUser, createMigratedDatabase } from './supabase-harness.mjs';

const ids = {
  studentA: '00000000-0000-4000-8000-00000000000a',
  studentB: '00000000-0000-4000-8000-00000000000b',
  teacher1: '00000000-0000-4000-8000-0000000000c1',
  teacher2: '00000000-0000-4000-8000-0000000000c2',
  advisor: '00000000-0000-4000-8000-0000000000d1',
  academic: '00000000-0000-4000-8000-0000000000e1',
};

let db;

before(async () => {
  const migrated = await createMigratedDatabase();
  assert.deepEqual(migrated.failed, [], 'every migration must run on a fresh database');
  db = migrated.db;
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ids.studentA}', 'hv-a@login.ipu.vn'), ('${ids.studentB}', 'hv-b@login.ipu.vn'),
      ('${ids.teacher1}', 'gv1@ipu.vn'), ('${ids.teacher2}', 'gv2@ipu.vn'),
      ('${ids.advisor}', 'tv@ipu.vn'), ('${ids.academic}', 'aca@ipu.vn');
    insert into public.accounts (id, display_name) values
      ('${ids.studentA}', 'HV A'), ('${ids.studentB}', 'HV B'),
      ('${ids.teacher1}', 'GV 1'), ('${ids.teacher2}', 'GV 2'),
      ('${ids.advisor}', 'Tư vấn'), ('${ids.academic}', 'Team Aca');
    insert into public.account_roles (account_id, role) values
      ('${ids.studentA}', 'student'), ('${ids.studentB}', 'student'),
      ('${ids.teacher1}', 'teacher'), ('${ids.teacher2}', 'teacher'),
      ('${ids.advisor}', 'advisor'), ('${ids.academic}', 'academic');
    insert into public.students (student_id, account_id, full_name, phone) values
      ('HV-A', '${ids.studentA}', 'Học viên A', '0900000001'),
      ('HV-B', '${ids.studentB}', 'Học viên B', '0900000002');
    insert into public.curricula (curriculum_id, name, level_name, session_count) values
      ('GA-TEST', 'Giáo án test', 'Foundation', 24);
    -- 2026-12-07 is a Monday (dow 1), so it is session 1 of a Mon/Wed/Fri schedule.
    insert into public.classes (class_id, name, teacher_account_id, curriculum_id, starts_on, schedule_days) values
      ('K1', 'Lớp K1', '${ids.teacher1}', 'GA-TEST', '2026-12-07', '{1,3,5}'),
      ('K2', 'Lớp K2', '${ids.teacher2}', 'GA-TEST', '2026-12-07', '{1,3,5}');
    insert into public.enrollments (class_id, student_id, status) values
      ('K1', 'HV-A', 'official'), ('K2', 'HV-B', 'official');
    insert into public.class_tasks (id, class_id, task_code, session_number, source, title, task_kind) values
      ('00000000-0000-4000-8000-0000000000f1', 'K1', 'k1-wt1', 1, 'master', 'WT1 K1', 'wt1'),
      ('00000000-0000-4000-8000-0000000000f2', 'K2', 'k2-wt1', 1, 'master', 'WT1 K2', 'wt1');
    insert into public.submissions (id, class_task_id, student_id, status, submitted_at, latest_version_number) values
      ('00000000-0000-4000-8000-0000000001a1', '00000000-0000-4000-8000-0000000000f1', 'HV-A', 'late', now(), 1),
      ('00000000-0000-4000-8000-0000000001b1', '00000000-0000-4000-8000-0000000000f2', 'HV-B', 'submitted', now(), 1);
    insert into public.submission_versions (submission_id, version_number, submitted_link_url, submitted_at) values
      ('00000000-0000-4000-8000-0000000001a1', 1, 'https://docs.google.com/document/d/aaa/edit', now()),
      ('00000000-0000-4000-8000-0000000001b1', 1, 'https://docs.google.com/document/d/bbb/edit', now());
  `);
});

const submissionA = '00000000-0000-4000-8000-0000000001a1';
const submissionB = '00000000-0000-4000-8000-0000000001b1';
const taskK1 = '00000000-0000-4000-8000-0000000000f1';
const taskK2 = '00000000-0000-4000-8000-0000000000f2';

const rows = async (tx, sql, params = []) => (await tx.query(sql, params)).rows;
const visibleStudents = async tx => (await rows(tx, 'select student_id from public.submissions order by student_id')).map(row => row.student_id);

// Runs a statement that must fail, without aborting the surrounding transaction.
async function expectError(tx, sql, params, pattern) {
  await tx.exec('savepoint expect_error');
  try {
    await tx.query(sql, params);
  } catch (error) {
    await tx.exec('rollback to savepoint expect_error');
    if (pattern) assert.match(error.message, pattern);
    return error;
  }
  await tx.exec('release savepoint expect_error');
  assert.fail(`expected an error from: ${sql}`);
}

// ---- Learners ---------------------------------------------------------------

test('a learner sees only their own submissions and versions', async () => {
  await asUser(db, ids.studentA, async tx => {
    assert.deepEqual(await visibleStudents(tx), ['HV-A']);
    const versions = await rows(tx, 'select submission_id from public.submission_versions');
    assert.deepEqual(versions.map(row => row.submission_id), [submissionA]);
  });
});

test('a learner cannot read another learner\'s profile', async () => {
  await asUser(db, ids.studentA, async tx => {
    const students = await rows(tx, 'select student_id from public.students order by 1');
    assert.deepEqual(students.map(row => row.student_id), ['HV-A']);
  });
});

test('a learner cannot create a submission in another learner\'s name', async () => {
  await asUser(db, ids.studentA, async tx => {
    await expectError(tx,
      `insert into public.submissions (class_task_id, student_id, status) values ($1, 'HV-B', 'submitted')`,
      [taskK2], /row-level security/);
  });
});

test('a learner cannot add a version to another learner\'s submission', async () => {
  await asUser(db, ids.studentA, async tx => {
    await expectError(tx,
      `insert into public.submission_versions (submission_id, version_number, submitted_link_url) values ($1, 2, 'https://docs.google.com/document/d/x/edit')`,
      [submissionB], /row-level security/);
  });
});

test('a learner cannot change another learner\'s submission', async () => {
  await asUser(db, ids.studentA, async tx => {
    const updated = await rows(tx, `update public.submissions set status = 'missing' where id = $1 returning id`, [submissionB]);
    assert.equal(updated.length, 0);
  });
});

test('a learner cannot create or edit CRM student records', async () => {
  await asUser(db, ids.studentA, async tx => {
    await expectError(tx, `insert into public.students (student_id, full_name) values ('HV-X', 'X')`, [], /row-level security/);
    const updated = await rows(tx, `update public.students set full_name = 'Đổi tên' where student_id = 'HV-A' returning student_id`);
    assert.equal(updated.length, 0, 'learners cannot edit even their own CRM record');
  });
});

test('an anonymous visitor sees no learner data', async () => {
  await asUser(db, null, async tx => {
    assert.deepEqual(await visibleStudents(tx), []);
    assert.equal((await rows(tx, 'select 1 from public.students')).length, 0);
    assert.equal((await rows(tx, 'select 1 from public.submission_versions')).length, 0);
  });
});

// ---- Staff ------------------------------------------------------------------

test('a teacher sees submissions of their own class only', async () => {
  await asUser(db, ids.teacher1, async tx => {
    assert.deepEqual(await visibleStudents(tx), ['HV-A']);
  });
  await asUser(db, ids.teacher2, async tx => {
    assert.deepEqual(await visibleStudents(tx), ['HV-B']);
  });
});

test('a teacher cannot update submissions outside their classes', async () => {
  await asUser(db, ids.teacher1, async tx => {
    const other = await rows(tx, `update public.submissions set locked_at = now() where id = $1 returning id`, [submissionB]);
    assert.equal(other.length, 0);
    const own = await rows(tx, `update public.submissions set locked_at = now() where id = $1 returning id`, [submissionA]);
    assert.equal(own.length, 1);
  });
});

test('advisors and the academic team see every learner (shared pool)', async () => {
  for (const staff of [ids.advisor, ids.academic]) {
    await asUser(db, staff, async tx => {
      assert.deepEqual(await visibleStudents(tx), ['HV-A', 'HV-B']);
    });
  }
});

test('only advisors (not teachers or the academic team) create CRM student records', async () => {
  await asUser(db, ids.advisor, async tx => {
    const created = await rows(tx, `insert into public.students (student_id, full_name) values ('HV-NEW', 'HV mới') returning student_id`);
    assert.equal(created.length, 1);
  });
  for (const staff of [ids.teacher1, ids.academic]) {
    await asUser(db, staff, async tx => {
      await expectError(tx, `insert into public.students (student_id, full_name) values ('HV-NEW', 'HV mới')`, [], /row-level security/);
    });
  }
});

// ---- IPU 54: submission link checks -------------------------------------------

const addVersion = (tx, link, metadata = {}) => tx.query(
  `insert into public.submission_versions (submission_id, version_number, submitted_link_url, metadata) values ($1, 9, $2, $3)`,
  [submissionA, link, JSON.stringify(metadata)],
);

test('IPU 54: links must be http(s) without spaces', async () => {
  await asUser(db, ids.studentA, async tx => {
    for (const link of ['javascript:alert(1)', 'data:text/html,hi', 'https://x.com/a b', 'ftp://x.com/file']) {
      await expectError(tx,
        `insert into public.submission_versions (submission_id, version_number, submitted_link_url) values ($1, 9, $2)`,
        [submissionA, link], /Link bài nộp không hợp lệ/);
    }
    await addVersion(tx, 'https://drive.google.com/drive/folders/abc');
  });
});

test('IPU 54: Google Docs submissions must link to a Google Docs document', async () => {
  await asUser(db, ids.studentA, async tx => {
    await expectError(tx,
      `insert into public.submission_versions (submission_id, version_number, submitted_link_url, metadata) values ($1, 9, $2, $3)`,
      [submissionA, 'https://drive.google.com/file/d/abc', JSON.stringify({ submissionMethod: 'google_docs' })],
      /Google Docs/);
    await addVersion(tx, 'https://docs.google.com/document/d/abc_D-1/edit?usp=sharing', { submissionMethod: 'google_docs' });
  });
});

test('IPU 54: empty links are stored as no link, and old rows are not rechecked', async () => {
  await db.transaction(async tx => {
  const [saved] = (await tx.query(
    `insert into public.submission_versions (submission_id, version_number, submitted_link_url, submitted_video_url) values ($1, 7, '   ', '') returning submitted_link_url, submitted_video_url`,
    [submissionA])).rows;
  assert.deepEqual(saved, { submitted_link_url: null, submitted_video_url: null });
  // A legacy row with a bad link (written before IPU 54) can still be updated in other columns.
  await tx.exec(`alter table public.submission_versions disable trigger submission_versions_validate_links`);
  await tx.query(`insert into public.submission_versions (submission_id, version_number, submitted_link_url) values ($1, 8, 'not a link')`, [submissionA]);
  await tx.exec(`alter table public.submission_versions enable trigger submission_versions_validate_links`);
  await tx.query(`update public.submission_versions set elapsed_seconds = 5 where submission_id = $1 and version_number = 8`, [submissionA]);
    await tx.rollback();
  });
});

// ---- IPU 55: failed phone sign-ins --------------------------------------------

test('IPU 55: browsers cannot read or write the failed sign-in log', async () => {
  for (const user of [null, ids.studentA, ids.advisor]) {
    await asUser(db, user, async tx => {
      await expectError(tx, 'select * from public.student_login_attempts', [], /permission denied/);
      await expectError(tx, `insert into public.student_login_attempts (identity_hash) values ('x')`, [], /permission denied/);
    });
  }
});

// ---- IPU 56: one-step extra submission ----------------------------------------

const submitExtra = (tx, args) => tx.query(
  'select public.submit_student_extra_work($1, $2, $3, $4, $5, $6) as result',
  [args.classId, args.type, args.title, args.link ?? null, args.video ?? null, JSON.stringify(args.metadata ?? {})],
);
const extraCounts = async tx => (await rows(tx, `
  select (select count(*) from public.class_tasks where source = 'student_extra')::int as tasks,
         (select count(*) from public.submissions s join public.class_tasks t on t.id = s.class_task_id where t.source = 'student_extra')::int as submissions
`))[0];

test('IPU 56: an extra submission saves task, submission and version together', async () => {
  await asUser(db, ids.studentA, async tx => {
    const { rows: [{ result }] } = await submitExtra(tx, {
      classId: 'K1', type: 'wt2', title: 'Bài thêm', link: 'https://docs.google.com/document/d/xyz/edit',
      metadata: { submissionMethod: 'google_docs', extraSubmission: true },
    });
    assert.equal(result.task.source, 'student_extra');
    assert.equal(result.task.owner_student_id, 'HV-A');
    assert.equal(result.submission.status, 'submitted');
    assert.equal(result.submission.latest_version_number, 1);
    assert.equal(result.version.version_number, 1);
    assert.equal(result.version.submitted_link_url, 'https://docs.google.com/document/d/xyz/edit');
    assert.deepEqual(await extraCounts(tx), { tasks: 1, submissions: 1 });
  });
});

test('IPU 56: a failed extra submission leaves nothing behind', async () => {
  await asUser(db, ids.studentA, async tx => {
    // Bad link: the version insert fails after the task insert, so all of it rolls back.
    await expectError(tx, 'select public.submit_student_extra_work($1, $2, $3, $4, $5, $6)',
      ['K1', 'wt1', 'Bài lỗi', 'https://drive.google.com/x', null, JSON.stringify({ submissionMethod: 'google_docs' })], /Google Docs/);
    await expectError(tx, 'select public.submit_student_extra_work($1, $2, $3, $4, $5, $6)',
      ['K1', 'wt1', 'Thiếu link', null, null, '{}'], /link Google Docs/);
    await expectError(tx, 'select public.submit_student_extra_work($1, $2, $3, $4, $5, $6)',
      ['K1', 'speaking', 'Thiếu video', null, null, '{}'], /video/);
    assert.deepEqual(await extraCounts(tx), { tasks: 0, submissions: 0 });
  });
});

test('IPU 56: learners can only submit extra work to a class they study in', async () => {
  await asUser(db, ids.studentA, async tx => {
    await expectError(tx, 'select public.submit_student_extra_work($1, $2, $3, $4, $5, $6)',
      ['K2', 'wt1', 'Lớp khác', 'https://docs.google.com/document/d/a/edit', null, '{}'], /chưa được ghi danh/);
  });
  await asUser(db, null, async tx => {
    await expectError(tx, 'select public.submit_student_extra_work($1, $2, $3, $4, $5, $6)',
      ['K1', 'wt1', 'Ẩn danh', 'https://docs.google.com/document/d/a/edit', null, '{}'], /permission denied|đăng nhập/);
  });
});

test('extra tasks are private to their owner among learners', async () => {
  await db.query(`insert into public.enrollments (class_id, student_id, status) values ('K1', 'HV-B', 'official')`);
  try {
    await asUser(db, ids.studentA, async tx => {
      await submitExtra(tx, { classId: 'K1', type: 'wt1', title: 'Riêng của A', link: 'https://docs.google.com/document/d/p/edit' });
      // Same transaction, now act as learner B in the same class.
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: ids.studentB, role: 'authenticated' })]);
      const seen = await rows(tx, `select title from public.class_tasks where source = 'student_extra'`);
      assert.deepEqual(seen, []);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: ids.teacher1, role: 'authenticated' })]);
      const teacherSees = await rows(tx, `select title from public.class_tasks where source = 'student_extra'`);
      assert.deepEqual(teacherSees.map(row => row.title), ['Riêng của A']);
    });
  } finally {
    await db.query(`delete from public.enrollments where class_id = 'K1' and student_id = 'HV-B'`);
  }
});

// ---- IPU 57: the server decides on time / late ---------------------------------

const pastTask = '00000000-0000-4000-8000-0000000002a1';
const futureTask = '00000000-0000-4000-8000-0000000002a2';
const selfTask = '00000000-0000-4000-8000-0000000002a3';
const seedDeadlineTasks = async tx => {
  await tx.exec(`
    insert into public.class_tasks (id, class_id, task_code, session_number, source, title, task_kind, submit_due_at, requires_teacher_marking) values
      ('${pastTask}', 'K1', 'k1-past', 2, 'master', 'Hạn đã qua', 'wt1', '2000-01-01T00:00:00Z', true),
      ('${futureTask}', 'K1', 'k1-future', 3, 'master', 'Hạn còn xa', 'wt1', '2999-01-01T00:00:00Z', true),
      ('${selfTask}', 'K1', 'k1-self', 4, 'master', 'Tự đánh dấu', 'listening', '2999-01-01T00:00:00Z', false);
  `);
};
const submitAs = async (tx, taskId, { claimedStatus = 'submitted', claimedAt = '2001-01-01T00:00:00Z' } = {}) => {
  const [submission] = await rows(tx,
    `insert into public.submissions (class_task_id, student_id, status, submitted_at, latest_version_number) values ($1, 'HV-A', $2, $3, 5) returning *`,
    [taskId, claimedStatus, claimedAt]);
  await tx.query(
    `insert into public.submission_versions (submission_id, version_number, submitted_link_url, submitted_at) values ($1, 1, 'https://docs.google.com/document/d/v/edit', $2)`,
    [submission.id, claimedAt]);
  return (await rows(tx, 'select * from public.submissions where id = $1', [submission.id]))[0];
};

test('IPU 57: a learner cannot rewrite the status of their own submission', async () => {
  await asUser(db, ids.studentA, async tx => {
    const before = (await rows(tx, 'select status, submitted_at, latest_version_number from public.submissions where id = $1', [submissionA]))[0];
    await tx.query(`update public.submissions set status = 'late', submitted_at = '2000-01-01', latest_version_number = 99 where id = $1`, [submissionA]);
    const after = (await rows(tx, 'select status, submitted_at, latest_version_number from public.submissions where id = $1', [submissionA]))[0];
    assert.deepEqual(after, before);
    // Draft edits still go through.
    const [draft] = await rows(tx, `update public.submissions set draft_link_url = 'https://x.com/d' where id = $1 returning draft_link_url`, [submissionA]);
    assert.equal(draft.draft_link_url, 'https://x.com/d');
  });
});

test('IPU 57: a learner cannot lock, unlock or move a submission', async () => {
  await asUser(db, ids.studentA, async tx => {
    await expectError(tx, `update public.submissions set locked_at = now() where id = $1`, [submissionA], /giáo viên/);
    await expectError(tx, `update public.submissions set class_task_id = $2 where id = $1`, [submissionA, taskK2], /Không thể chuyển/);
  });
});

test('IPU 57: late or on time comes from the deadline and the server clock', async () => {
  await asUser(db, ids.studentA, async tx => {
    const late = await submitAs(tx, pastTask, { claimedStatus: 'submitted' });
    assert.equal(late.status, 'late', 'claiming "submitted" after the deadline does not help');
    const onTime = await submitAs(tx, futureTask, { claimedStatus: 'late' });
    assert.equal(onTime.status, 'submitted');
    assert.equal(onTime.latest_version_number, 1, 'the version count comes from real versions');
    assert.ok(new Date(onTime.submitted_at) > new Date('2020-01-01'), 'the browser cannot backdate a submission');
    const [version] = await rows(tx, 'select submitted_at from public.submission_versions where submission_id = $1', [onTime.id]);
    assert.ok(new Date(version.submitted_at) > new Date('2020-01-01'));
  }, seedDeadlineTasks);
});

test('IPU 57: self-complete works only for tasks that need no teacher marking', async () => {
  await asUser(db, ids.studentA, async tx => {
    const [done] = await rows(tx,
      `insert into public.submissions (class_task_id, student_id, self_completed_at) values ($1, 'HV-A', '2000-01-01') returning status, self_completed_at`, [selfTask]);
    assert.equal(done.status, 'submitted');
    assert.ok(new Date(done.self_completed_at) > new Date('2020-01-01'));
    const [marked] = await rows(tx,
      `insert into public.submissions (class_task_id, student_id, status, self_completed_at) values ($1, 'HV-A', 'submitted', now()) returning status, self_completed_at`, [futureTask]);
    assert.deepEqual(marked, { status: 'missing', self_completed_at: null });
  }, seedDeadlineTasks);
});

test('IPU 57: teachers still set status and lock submissions', async () => {
  await asUser(db, ids.teacher1, async tx => {
    const [row] = await rows(tx, `update public.submissions set status = 'late', locked_at = now() where id = $1 returning status, locked_at`, [submissionA]);
    assert.equal(row.status, 'late');
    assert.ok(row.locked_at);
  });
});

test('IPU 57: session dates follow the class schedule and days off', async () => {
  await db.transaction(async tx => {
    const date = async n => (await rows(tx, `select public.class_session_date('K1', $1)::text as d`, [n]))[0].d;
    // K1: starts Monday 2026-12-07, Mon/Wed/Fri.
    assert.equal(await date(1), '2026-12-07');
    assert.equal(await date(3), '2026-12-11');
    await tx.exec(`
      insert into public.class_calendar_entries (scope, starts_on, ends_on, title) values ('global', '2026-12-09', '2026-12-09', 'Nghỉ chung');
      insert into public.class_calendar_entries (scope, class_id, starts_on, ends_on, title) values ('class', 'K1', '2026-12-14', '2026-12-14', 'Nghỉ lớp');
    `);
    assert.equal(await date(2), '2026-12-11');
    assert.equal(await date(3), '2026-12-16');
    assert.equal((await rows(tx, `select public.class_session_date('K2', 2)::text as d`))[0].d, '2026-12-11');
    assert.equal(await date(0), null);
    await tx.rollback();
  });
});

test('IPU 57: the curriculum deadline rule gives the due time (Vietnam 23:59)', async () => {
  await db.transaction(async tx => {
    const due = async () => (await rows(tx, `select to_char(public.class_task_due_at($1) at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as d`, [taskK1]))[0].d;
    assert.equal(await due(), null, 'no rule, no deadline');
    await tx.exec(`insert into public.curriculum_deadline_rules (curriculum_id, task_kind, submit_deadline_days) values ('GA-TEST', 'wt1', 2)`);
    // Session 1 = 2026-12-07, + 2 days = 2026-12-09 23:59 in Vietnam = 16:59 UTC.
    assert.equal(await due(), '2026-12-09 16:59');
    await tx.exec(`update public.curriculum_deadline_rules set submit_deadline_days = null`);
    assert.equal(await due(), '2026-12-07 16:59', 'empty days means due on the lesson day, as on the web');
    await tx.exec(`update public.curriculum_deadline_rules set submit_due_at_course_end = true`);
    // Session 24 of a Mon/Wed/Fri class starting 2026-12-07 is Friday 2027-01-29.
    assert.equal(await due(), '2027-01-29 16:59');
    await tx.exec(`update public.class_tasks set submit_due_at = '2026-12-20T10:00:00Z' where id = '${taskK1}'`);
    assert.equal(await due(), '2026-12-20 10:00', 'a deadline set on the task wins');
    await tx.rollback();
  });
});

test('IPU 57: deleting a version recalculates status with the same deadline rule', async () => {
  await asUser(db, ids.studentA, async tx => {
    const late = await submitAs(tx, pastTask);
    await tx.query(
      `insert into public.submission_versions (submission_id, version_number, submitted_link_url) values ($1, 2, 'https://docs.google.com/document/d/v2/edit')`, [late.id]);
    const [v2] = await rows(tx, 'select id from public.submission_versions where submission_id = $1 and version_number = 2', [late.id]);
    await tx.query('select public.delete_submission_version($1)', [v2.id]);
    const [after] = await rows(tx, 'select status, latest_version_number from public.submissions where id = $1', [late.id]);
    assert.deepEqual(after, { status: 'late', latest_version_number: 1 });
  }, seedDeadlineTasks);
});

test('IPU 59: the Google Drive backup tables are gone and submissions are untouched', async () => {
  const { rows: left } = await db.query(
    `select table_name from information_schema.tables where table_schema = 'public' and table_name like 'student_google_%'`);
  assert.deepEqual(left, []);
  const { rows: [count] } = await db.query('select count(*)::int as n from public.submission_versions');
  assert.ok(count.n > 0);
});

test('IPU 60: the class teacher can mark any Google Docs submission as graded', async () => {
  for (const kind of ['wt2', 'personal', 'ksmm', 'slides', 'writing_practice', 'final_writing']) {
    for (const [person, method, allowed] of [
      [ids.teacher1, 'google_docs', true],
      [ids.teacher2, 'google_docs', false],
      [ids.studentA, 'google_docs', false],
      [ids.teacher1, 'ipu_editor', false],
    ]) {
      let versionId;
      await asUser(db, person, async tx => {
        const mark = tx.query(
          `insert into public.external_submission_reviews (submission_version_id, teacher_account_id) values ($1, $2) returning 1 as ok`,
          [versionId, person]);
        if (allowed) assert.equal((await mark).rows.length, 1, kind);
        else await assert.rejects(mark, /row-level security/, `${kind} ${method}`);
      }, async tx => {
        await tx.query(`update public.class_tasks set task_kind = $1 where task_code = 'k1-wt1'`, [kind]);
        const { rows: [version] } = await tx.query(
          `update public.submission_versions set metadata = jsonb_build_object('submissionMethod', $1::text)
           where submission_id = $2 returning id`, [method, submissionA]);
        versionId = version.id;
      });
    }
  }
});

// ---- Student account link (IPU 63) -----------------------------------------

// A superintendent account that a hostile student-row edit would try to reach.
const superId = '00000000-0000-4000-8000-0000000000aa';
const seedSuperintendent = tx => tx.exec(`
  insert into auth.users (id, email) values ('${superId}', 'tong@ipu.vn');
  insert into public.accounts (id, display_name) values ('${superId}', 'Tổng tài');
  insert into public.account_roles (account_id, role) values ('${superId}', 'superintendent');
`);

test('an advisor cannot point a student record at another account', async () => {
  await asUser(db, ids.advisor, async tx => {
    await expectError(tx, `update public.students set account_id = $1 where student_id = 'HV-A'`,
      [superId], /liên kết tài khoản/);
    await expectError(tx, `insert into public.students (student_id, account_id, full_name) values ('HV-X', $1, 'X')`,
      [superId], /liên kết tài khoản/);
  }, seedSuperintendent);
});

test('an advisor can still edit and create student records', async () => {
  await asUser(db, ids.advisor, async tx => {
    const updated = await rows(tx,
      `update public.students set full_name = 'Tên mới', account_id = account_id where student_id = 'HV-A' returning student_id`);
    assert.equal(updated.length, 1);
    const inserted = await rows(tx, `insert into public.students (student_id, full_name) values ('HV-X', 'X') returning student_id`);
    assert.equal(inserted.length, 1);
  });
});

test('a superintendent can change a student account link', async () => {
  await asUser(db, superId, async tx => {
    const updated = await rows(tx, `update public.students set account_id = null where student_id = 'HV-A' returning student_id`);
    assert.equal(updated.length, 1);
  }, seedSuperintendent);
});

test('nobody signed in can call the old password reset function', async () => {
  await asUser(db, ids.advisor, async tx => {
    await expectError(tx, `select public.reset_student_login_password('HV-A', 'mat-khau-moi')`, [], /permission denied/);
  });
});

test('the check for already hijacked student records finds a staff link', async () => {
  const verify = await readFile(new URL('../../supabase/scripts/verify_063_protect_student_account_link.sql', import.meta.url), 'utf8');
  await db.transaction(async tx => {
    assert.equal((await tx.query(verify)).rows.length, 0);
    await seedSuperintendent(tx);
    await tx.exec(`update public.students set account_id = '${superId}' where student_id = 'HV-A'`);
    assert.deepEqual((await tx.query(verify)).rows.map(row => row.account_id), [superId]);
    await tx.rollback();
  });
});

test('IPU 64: a classmate cannot read handover notes about another learner', async () => {
  const seed = tx => tx.exec(`
    insert into public.enrollments (class_id, student_id, status) values ('K1', 'HV-B', 'official');
    insert into public.teacher_student_handover_notes (class_id, student_id, note) values ('K1', 'HV-B', 'ghi chú riêng');
  `);
  const notes = tx => rows(tx, 'select note from public.teacher_student_handover_notes');
  for (const [who, expected] of [[ids.studentA, 0], [ids.studentB, 0], [ids.teacher1, 1], [ids.advisor, 1]]) {
    await asUser(db, who, async tx => assert.equal((await notes(tx)).length, expected, who), seed);
  }
});
