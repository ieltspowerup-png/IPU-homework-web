// IPU staff accounts: list, create, update, reset password, delete.
// Only a signed-in superintendent (Tổng tài) may use it; the service-role key
// stays inside the Edge Function. Keep "Verify JWT" on when deploying.

import { createClient } from "npm:@supabase/supabase-js@2";

// CORS: only the IPU web origins may call this function from a browser.
// IPU_SITE_ORIGIN may add one or more comma-separated site URLs; a path such
// as /IPU-homework-web/ is ignored, only the origin is compared.
const allowedOrigins = new Set([
  "https://ieltspowerup-png.github.io",
  "https://ipu-ielts-power-up-v3.damdutri1999.chatgpt.site",
  ...String(Deno.env.get("IPU_SITE_ORIGIN") || "").split(",").map((value) => {
    try {
      return new URL(value.trim()).origin;
    } catch {
      return "";
    }
  }).filter(Boolean),
]);

function corsHeadersFor(request: Request) {
  const origin = request.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
  if (allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

const validRoles = new Set([
  "teacher",
  "academic",
  "advisor",
  "superintendent",
]);

Deno.serve(async (request) => {
  const corsHeaders = corsHeadersFor(request);

  function reply(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: corsHeaders,
    });
  }

  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const authHeader = request.headers.get("Authorization");
  const jwt = authHeader?.replace("Bearer ", "");

  if (!jwt) {
    return reply({ error: "Chưa đăng nhập." }, 401);
  }

  // Hai biến này có sẵn nội bộ trong Supabase Edge Functions.
  // Không đưa chúng vào website.
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );

  // Xác định người đang gọi function.
  const { data: userData, error: userError } = await admin.auth.getUser(jwt);

  if (userError || !userData.user) {
    return reply({ error: "Phiên đăng nhập không hợp lệ." }, 401);
  }

  // Chỉ Tổng tài mới được quản lý account.
  const { data: callerRoles, error: roleError } = await admin
    .from("account_roles")
    .select("role")
    .eq("account_id", userData.user.id);

  if (
    roleError ||
    !callerRoles?.some((item) => item.role === "superintendent")
  ) {
    return reply({ error: "Bạn không có quyền Tổng tài." }, 403);
  }

  // Lấy danh sách nhân sự.
  if (request.method === "GET") {
    const { data, error } = await admin
      .from("accounts")
      .select(`
        id,
        display_name,
        email,
        active,
        created_at,
        updated_at,
        account_roles(role)
      `)
      .order("display_name");

    if (error) return reply({ error: error.message }, 400);

    const staff = (data || [])
      .map((account) => ({
        id: account.id,
        name: account.display_name,
        email: account.email,
        active: account.active,
        createdAt: account.created_at,
        updatedAt: account.updated_at,
        roles: (account.account_roles || [])
          .map((item: { role: string }) => item.role)
          .filter((role: string) => validRoles.has(role)),
      }))
      .filter((account) => account.roles.length > 0);

    return reply({ staff });
  }

  if (request.method !== "POST") {
    return reply({ error: "Method không hợp lệ." }, 405);
  }

  const payload = await request.json();
  const action = payload.action;

  // Tạo tài khoản nhân sự thật.
  if (action === "create") {
    const name = String(payload.name || "").trim();
    const email = String(payload.email || "").trim().toLowerCase();
    const password = String(payload.password || "");
    const roles = [...new Set(payload.roles || [])].filter((role) =>
      validRoles.has(role),
    );

    if (!name || !email || password.length < 6 || !roles.length) {
      return reply(
        { error: "Cần tên, email, mật khẩu và ít nhất một role." },
        400,
      );
    }

    const { data: authData, error: authError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

    if (authError || !authData.user) {
      return reply({ error: authError?.message || "Không thể tạo user." }, 400);
    }

    const accountId = authData.user.id;

    const { error: accountError } = await admin.from("accounts").insert({
      id: accountId,
      display_name: name,
      email,
      active: true,
    });

    if (accountError) {
      await admin.auth.admin.deleteUser(accountId);
      return reply({ error: accountError.message }, 400);
    }

    const { error: rolesError } = await admin
      .from("account_roles")
      .insert(roles.map((role) => ({ account_id: accountId, role })));

    if (rolesError) {
      return reply({ error: rolesError.message }, 400);
    }

    return reply({ success: true, accountId });
  }

  // Cập nhật thông tin, role và khoá/mở tài khoản.
  if (action === "update") {
    const accountId = String(payload.accountId || "");
    const name = String(payload.name || "").trim();
    const email = String(payload.email || "").trim().toLowerCase();
    const active = Boolean(payload.active);
    const roles = [...new Set(payload.roles || [])].filter((role) =>
      validRoles.has(role),
    );

    if (!accountId || !name || !email || !roles.length) {
      return reply({ error: "Thông tin tài khoản chưa đầy đủ." }, 400);
    }

    const { error: authError } = await admin.auth.admin.updateUserById(
      accountId,
      { email },
    );

    if (authError) return reply({ error: authError.message }, 400);

    const { error: accountError } = await admin
      .from("accounts")
      .update({
        display_name: name,
        email,
        active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", accountId);

    if (accountError) return reply({ error: accountError.message }, 400);

    await admin.from("account_roles").delete().eq("account_id", accountId);

    const { error: rolesError } = await admin
      .from("account_roles")
      .insert(roles.map((role) => ({ account_id: accountId, role })));

    if (rolesError) return reply({ error: rolesError.message }, 400);

    return reply({ success: true });
  }

  // Reset mật khẩu — không bao giờ đọc/hiển thị mật khẩu cũ.
  if (action === "reset-password") {
    const accountId = String(payload.accountId || "");
    const password = String(payload.password || "");

    if (!accountId || password.length < 6) {
      return reply({ error: "Mật khẩu mới cần tối thiểu 6 ký tự." }, 400);
    }

    const { error } = await admin.auth.admin.updateUserById(accountId, {
      password,
    });

    if (error) return reply({ error: error.message }, 400);

    return reply({ success: true });
  }

  if (action === "delete") {
    const accountId = String(payload.accountId || "");

    if (!accountId) {
      return reply({ error: "Thiếu mã tài khoản." }, 400);
    }

    if (accountId === userData.user.id) {
      return reply(
        { error: "Bạn không thể xoá chính tài khoản Tổng tài đang đăng nhập." },
        400,
      );
    }

    const { error } = await admin.auth.admin.deleteUser(accountId);

    if (error) {
      return reply({ error: error.message }, 400);
    }

    return reply({ success: true });
  }

  return reply({ error: "Thao tác không hợp lệ." }, 400);
});
