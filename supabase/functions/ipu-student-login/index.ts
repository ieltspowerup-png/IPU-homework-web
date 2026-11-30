// IPU student-login provisioning.
//
// This Edge Function is the only supported way to create, repair, or reset a
// learner's Auth account.  Never insert directly into auth.users/auth.identities
// from a SQL migration: GoTrue owns those tables and expects additional state.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const normalizedPhone = (value: unknown) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('0084')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  return digits;
};

async function signInWithStudentPhone(url: string, serviceRoleKey: string, input: Record<string, unknown>) {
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

  // Never reveal whether a phone number belongs to an account. Duplicate
  // numbers also fail closed so credentials can never open the wrong profile.
  if (matchingStudents.length !== 1) return json({ error: 'Thông tin đăng nhập chưa đúng.' }, 401);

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
  if (error || !data.session) return json({ error: 'Thông tin đăng nhập chưa đúng.' }, 401);
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Phương thức không hợp lệ.' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!url || !serviceRoleKey) throw new Error('Thiếu cấu hình Supabase của máy chủ.');

    const input = await request.json();
    if (input?.action === 'signIn') {
      try {
        return await signInWithStudentPhone(url, serviceRoleKey, input);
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
});
