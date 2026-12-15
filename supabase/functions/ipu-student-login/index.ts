// IPU student-login provisioning.
//
// This Edge Function is the only supported way to create, repair, or reset a
// learner's Auth account.  Never insert directly into auth.users/auth.identities
// from a SQL migration: GoTrue owns those tables and expects additional state.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

// CORS: only the IPU web origins may call this function from a browser.
// IPU_SITE_ORIGIN may hold one or more comma-separated site URLs (a path such
// as /IPU-homework-web/ is ignored; only the origin is compared). The known
// origins stay allowed so a missing secret cannot lock learners out of phone
// sign-in. The old chatgpt.site address still runs an older build until the
// owner retires it (see branch sites/chuyen-huong-sang-github-pages). Local development origins are allowed too.
const knownSiteOrigins = [
  'https://ieltspowerup-png.github.io',
  'https://ipu-ielts-power-up-v3.damdutri1999.chatgpt.site',
];
const allowedOrigins = new Set([
  ...knownSiteOrigins,
  ...String(Deno.env.get('IPU_SITE_ORIGIN') || '').split(',').map((value) => {
    try { return new URL(value.trim()).origin; } catch { return ''; }
  }).filter(Boolean),
]);
const isLocalDevelopmentOrigin = (origin: string) =>
  /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);

const corsHeadersFor = (request: Request): Record<string, string> => {
  const origin = request.headers.get('Origin') || '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (allowedOrigins.has(origin) || isLocalDevelopmentOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Failed phone sign-ins are counted in public.student_login_attempts (IPU 55)
// so a password cannot be guessed endlessly. Only SHA-256 hashes of the phone
// number and IP are stored. Any problem with the counter (for example the
// table not created yet) fails open: sign-in keeps working and the error is
// logged, because locking every learner out is worse than a missing limit.
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_PHONE = 5;
const MAX_FAILURES_PER_IP = 30;
const ATTEMPT_RETENTION_MS = 24 * 60 * 60 * 1000;
type AdminClient = SupabaseClient;

const sha256Hex = async (text: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const clientIpOf = (request: Request) =>
  (request.headers.get('cf-connecting-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]
    || request.headers.get('x-real-ip')
    || '').trim();

async function isSignInRateLimited(admin: AdminClient, identityHash: string, ipHash: string | null) {
  const since = new Date(Date.now() - ATTEMPT_WINDOW_MS).toISOString();
  try {
    const byPhone = await admin.from('student_login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('identity_hash', identityHash).gte('attempted_at', since);
    if (byPhone.error) throw byPhone.error;
    if ((byPhone.count || 0) >= MAX_FAILURES_PER_PHONE) return true;
    if (!ipHash) return false;
    const byIp = await admin.from('student_login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash).gte('attempted_at', since);
    if (byIp.error) throw byIp.error;
    return (byIp.count || 0) >= MAX_FAILURES_PER_IP;
  } catch (error) {
    console.error('Sign-in rate-limit check failed; allowing this attempt.', error);
    return false;
  }
}

async function recordSignInFailure(admin: AdminClient, identityHash: string, ipHash: string | null) {
  try {
    const inserted = await admin.from('student_login_attempts').insert({ identity_hash: identityHash, ip_hash: ipHash });
    if (inserted.error) throw inserted.error;
    const purged = await admin.from('student_login_attempts')
      .delete().lt('attempted_at', new Date(Date.now() - ATTEMPT_RETENTION_MS).toISOString());
    if (purged.error) throw purged.error;
  } catch (error) {
    console.error('Could not record a failed sign-in attempt.', error);
  }
}

async function clearSignInFailures(admin: AdminClient, identityHash: string) {
  const { error } = await admin.from('student_login_attempts').delete().eq('identity_hash', identityHash);
  if (error) console.error('Could not clear failed sign-in attempts.', error);
}

const normalizedPhone = (value: unknown) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0084')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  return digits;
};

// IPU 58 adds students.phone_normalized (same rule as normalizedPhone) with an
// index, so a sign-in reads one or two rows. Two rows are enough to detect a
// duplicate number. Until IPU 58 is applied, fall back to scanning the table.
async function studentsWithPhone(admin: AdminClient, phone: string) {
  const indexed = await admin.from('students').select('student_id, phone')
    .eq('phone_normalized', phone).limit(2);
  if (!indexed.error) return indexed.data || [];
  if (indexed.error.code !== '42703' && !/phone_normalized/.test(indexed.error.message || '')) throw indexed.error;

  const matchingStudents: Array<{ student_id: string; phone: string }> = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin.from('students').select('student_id, phone')
      .not('phone', 'is', null).range(from, from + pageSize - 1);
    if (error) throw error;
    for (const student of data || []) {
      if (normalizedPhone(student.phone) === phone) matchingStudents.push(student);
    }
    if (!data || data.length < pageSize || matchingStudents.length > 1) break;
  }
  return matchingStudents;
}

async function signInWithStudentPhone(url: string, serviceRoleKey: string, input: Record<string, unknown>, clientIp: string) {
  const rawIdentity = String(input.identity || '').trim();
  if (!/^\+?[\d\s().-]+$/.test(rawIdentity)) {
    return json({ error: 'Thông tin đăng nhập chưa đúng.' }, 401);
  }
  const phone = normalizedPhone(input.identity);
  const password = String(input.password || '');
  if (phone.length < 9 || phone.length > 12 || !password) {
    return json({ error: 'Thông tin đăng nhập chưa đúng.' }, 401);
  }

  const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const identityHash = await sha256Hex(`phone:${phone}`);
  const ipHash = clientIp ? await sha256Hex(`ip:${clientIp}`) : null;
  // Same answer whether or not the phone number exists, so the limit cannot
  // be used to discover which numbers belong to learners.
  if (await isSignInRateLimited(admin, identityHash, ipHash)) {
    return json({ error: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.' }, 429);
  }
  const fail = async () => {
    await recordSignInFailure(admin, identityHash, ipHash);
    return json({ error: 'Thông tin đăng nhập chưa đúng.' }, 401);
  };

  const matchingStudents = await studentsWithPhone(admin, phone);

  // Never reveal whether a phone number belongs to an account. Duplicate
  // numbers also fail closed so credentials can never open the wrong profile.
  if (matchingStudents.length !== 1) return await fail();

  let publishableKeys: Record<string, string> = {};
  try { publishableKeys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}'); } catch { /* use the legacy key below */ }
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || publishableKeys.default || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '';
  if (!anonKey) throw new Error('Thiếu cấu hình xác thực công khai của Supabase.');
  const auth = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const student = matchingStudents[0];
  const { data, error } = await auth.auth.signInWithPassword({
    email: `${student.student_id.toLowerCase()}@login.ipu.vn`,
    password,
  });
  if (error || !data.session) return await fail();
  await clearSignInFailures(admin, identityHash);
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
}

Deno.serve(async (request) => {
  const cors = corsHeadersFor(request);
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const response = await handleRequest(request);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(cors)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
});

async function handleRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Phương thức không hợp lệ.' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!url || !serviceRoleKey) throw new Error('Thiếu cấu hình Supabase của máy chủ.');

    const input = await request.json();
    if (input?.action === 'signIn') {
      try {
        return await signInWithStudentPhone(url, serviceRoleKey, input, clientIpOf(request));
      } catch (error) {
        console.error('Student phone sign-in failed.', error);
        return json({ error: 'Không thể đăng nhập lúc này. Vui lòng thử lại sau.' }, 500);
      }
    }

    const authorization = request.headers.get('Authorization') || '';
    const accessToken = authorization.replace(/^Bearer\s+/i, '').trim();
    if (!accessToken) return json({ error: 'Thiếu phiên đăng nhập.' }, 401);
    const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    // Verify the staff access token explicitly with Supabase Auth.  This keeps
    // the endpoint safe even when the Edge gateway JWT check is disabled to
    // support the web runtime's current session flow.
    const { data: userData, error: userError } = await admin.auth.getUser(accessToken);
    if (userError || !userData.user) return json({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);

    const { data: roleRows, error: roleError } = await admin
      .from('account_roles')
      .select('role')
      .eq('account_id', userData.user.id);
    if (roleError) throw roleError;
    const canManageStudents = (roleRows || []).some(({ role }) => role === 'advisor' || role === 'superintendent');
    if (!canManageStudents) return json({ error: 'Bạn không có quyền quản lý đăng nhập học viên.' }, 403);

    const studentId = String(input?.studentId || '').trim().toUpperCase();
    const password = String(input?.password || '123456');
    const rebuild = Boolean(input?.rebuild);
    if (!/^HV-[A-Z0-9-]+$/.test(studentId)) return json({ error: 'Mã học viên không hợp lệ.' }, 400);
    if (password.length < 6) return json({ error: 'Mật khẩu cần có ít nhất 6 ký tự.' }, 400);

    const { data: student, error: studentError } = await admin
      .from('students')
      .select('student_id, full_name, account_id')
      .eq('student_id', studentId)
      .maybeSingle();
    if (studentError) throw studentError;
    if (!student) return json({ error: `Không tìm thấy học viên ${studentId}.` }, 404);

    const email = `${student.student_id.toLowerCase()}@login.ipu.vn`;
    let currentId = student.account_id as string | null;

    // If an orphan account exists with the same email (for example from the
    // old SQL implementation), locate it so it can be safely rebuilt.
    if (!currentId) {
      let page = 1;
      while (page <= 10 && !currentId) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        const found = (data.users || []).find((candidate) => candidate.email?.toLowerCase() === email);
        currentId = found?.id || null;
        if ((data.users || []).length < 1000) break;
        page += 1;
      }
    }

    let authUserId = currentId;
    if (authUserId && !rebuild) {
      const { error } = await admin.auth.admin.updateUserById(authUserId, {
        password,
        email_confirm: true,
        user_metadata: { student_id: student.student_id, full_name: student.full_name },
      });
      // An old manually-created Auth row may be malformed. Rebuild it rather
      // than presenting an opaque GoTrue database error to staff.
      if (error) authUserId = null;
    }

    if (!authUserId || rebuild) {
      if (currentId) {
        // Deleting through the Auth Admin API also removes its public account
        // row and clears students.account_id through the existing foreign key.
        await admin.auth.admin.deleteUser(currentId).catch(() => undefined);
      }
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { student_id: student.student_id, full_name: student.full_name },
      });
      if (error || !data.user) throw error || new Error('Không thể tạo tài khoản Auth.');
      authUserId = data.user.id;
    }

    const { error: accountError } = await admin.from('accounts').upsert({
      id: authUserId,
      username: student.student_id,
      display_name: student.full_name,
      email,
      active: true,
      updated_at: new Date().toISOString(),
    });
    if (accountError) throw accountError;
    const { error: roleUpsertError } = await admin.from('account_roles').upsert({ account_id: authUserId, role: 'student' });
    if (roleUpsertError) throw roleUpsertError;
    const { error: linkError } = await admin.from('students').update({ account_id: authUserId, updated_at: new Date().toISOString() }).eq('student_id', student.student_id);
    if (linkError) throw linkError;

    return json({ studentId: student.student_id, email, accountId: authUserId });
  } catch (error) {
    console.error(error);
    return json({ error: error instanceof Error ? error.message : 'Không thể đồng bộ đăng nhập học viên.' }, 500);
  }
}
