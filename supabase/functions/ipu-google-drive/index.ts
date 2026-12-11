import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": new URL((Deno.env.get("IPU_SITE_ORIGIN") || "https://ieltspowerup-png.github.io/IPU-homework-web/").split(",")[0].trim()).origin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
const redirect = (url: string) => new Response(null, { status: 302, headers: { ...cors, Location: url } });
const env = (key: string) => Deno.env.get(key) || "";
const supabaseUrl = env("SUPABASE_URL");
const anonKey = env("SUPABASE_ANON_KEY");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
const clientId = env("GOOGLE_CLIENT_ID");
const clientSecret = env("GOOGLE_CLIENT_SECRET");
const callbackUrl = `${supabaseUrl}/functions/v1/ipu-google-drive/callback`;
const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
async function encryptionKey() {
  return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${clientSecret}:ipu-student-drive-refresh-token-v1`)), "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), new TextEncoder().encode(value));
  return { refresh_token_ciphertext: btoa(String.fromCharCode(...new Uint8Array(cipher))), refresh_token_iv: btoa(String.fromCharCode(...iv)) };
}
async function decrypt(ciphertext: string, encodedIv: string) {
  const bytes = (value: string) => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(encodedIv) }, await encryptionKey(), bytes(ciphertext));
  return new TextDecoder().decode(plain);
}
async function authenticatedStudent(req: Request) {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Vui lòng đăng nhập lại.");
  const userClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await userClient.auth.getUser(token);
  if (error || !data.user) throw new Error("Phiên đăng nhập không hợp lệ.");
  const { data: student } = await admin.from("students").select("student_id").eq("account_id", data.user.id).maybeSingle();
  if (!student?.student_id) throw new Error("Chức năng này chỉ dành cho tài khoản học viên.");
  return { user: data.user, studentId: student.student_id };
}
async function accessToken(refreshToken: string) {
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }) });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Không thể kết nối Google Drive. Hãy kết nối lại tài khoản Google.");
  return result.access_token as string;
}
async function google(access: string, url: string, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${access}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}) } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error?.message || "Google Drive chưa hoàn tất thao tác.");
  return result;
}
function textFromHtml(html: string) {
  return html.replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, "\n[Ảnh trong bài: $1]\n")
    .replace(/<br\s*\/?\s*>|<\/(p|div|li|h[1-6]|tr)>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, "\n\n").trim();
}
function safeSiteReturn(status: string) {
  // IPU_SITE_ORIGIN có thể kèm đường dẫn con (GitHub Pages: https://tên.github.io/IPU-homework-web/).
  const siteBase = (env("IPU_SITE_ORIGIN") || "https://ieltspowerup-png.github.io/IPU-homework-web/").split(",")[0].trim().replace(/\/?$/, "/");
  const target = new URL("app/", siteBase);
  target.search = `?role=student&screen=drive-backup&googleDrive=${encodeURIComponent(status)}`;
  return target.toString();
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!supabaseUrl || !anonKey || !serviceKey || !clientId || !clientSecret) return json({ error: "Google Drive chưa được cấu hình đầy đủ trong Supabase Secrets." }, 503);
  const url = new URL(req.url);
  if (req.method === "GET" && url.pathname.endsWith("/callback")) {
    const code = url.searchParams.get("code"), state = url.searchParams.get("state");
    if (!code || !state) return redirect(safeSiteReturn("error"));
    try {
      const stateHash = await digest(state);
      const { data: oauthState } = await admin.from("student_google_oauth_states").select("account_id, expires_at, consumed_at").eq("state_hash", stateHash).maybeSingle();
      if (!oauthState || oauthState.consumed_at || new Date(oauthState.expires_at) < new Date()) return redirect(safeSiteReturn("expired"));
      const { error: consumeError } = await admin.from("student_google_oauth_states").update({ consumed_at: new Date().toISOString() }).eq("state_hash", stateHash).is("consumed_at", null);
      if (consumeError) throw consumeError;
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: callbackUrl, grant_type: "authorization_code" }) });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || !tokens.refresh_token) throw new Error("Google chưa cấp quyền Drive. Hãy kết nối lại và chấp thuận quyền truy cập.");
      const { data: student } = await admin.from("students").select("student_id").eq("account_id", oauthState.account_id).maybeSingle();
      if (!student?.student_id) throw new Error("Không xác định được tài khoản học viên.");
      const encrypted = await encrypt(tokens.refresh_token);
      const { error } = await admin.from("student_google_drive_connections").upsert({ student_id: student.student_id, ...encrypted, backup_enabled: true, updated_at: new Date().toISOString() });
      if (error) throw error;
      return redirect(safeSiteReturn("connected"));
    } catch (error) {
      console.error("Drive OAuth callback failed", error);
      return redirect(safeSiteReturn("error"));
    }
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { user, studentId } = await authenticatedStudent(req);
    const body = await req.json().catch(() => ({}));
    if (body.action === "start") {
      const state = crypto.randomUUID() + crypto.randomUUID();
      const { error } = await admin.from("student_google_oauth_states").insert({ state_hash: await digest(state), account_id: user.id, expires_at: new Date(Date.now() + 10 * 60_000).toISOString() });
      if (error) throw error;
      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.search = new URLSearchParams({ client_id: clientId, redirect_uri: callbackUrl, response_type: "code", access_type: "offline", prompt: "consent", scope: "https://www.googleapis.com/auth/drive.file", state }).toString();
      return json({ authUrl: authUrl.toString() });
    }
    if (body.action === "status") {
      const [{ data: connection }, { data: backups }] = await Promise.all([
        admin.from("student_google_drive_connections").select("folder_id, folder_name, document_url, backup_enabled").eq("student_id", studentId).maybeSingle(),
        admin.from("student_google_drive_backups").select("version_id, status, error_message, created_at").eq("student_id", studentId).order("created_at", { ascending: false }).limit(30),
      ]);
      return json({ connected: Boolean(connection), connection, backups: backups || [] });
    }
    const { data: connection } = await admin.from("student_google_drive_connections").select("*").eq("student_id", studentId).maybeSingle();
    if (!connection) throw new Error("Kết nối Google Drive trước khi thiết lập sao lưu.");
    const token = await decrypt(connection.refresh_token_ciphertext, connection.refresh_token_iv);
    const access = await accessToken(token);
    if (body.action === "set-folder") {
      const name = String(body.folderName || "IPU - Bài nộp").trim().slice(0, 100);
      const folder = await google(access, "https://www.googleapis.com/drive/v3/files?fields=id,name", { method: "POST", body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }) });
      const { error } = await admin.from("student_google_drive_connections").update({ folder_id: folder.id, folder_name: folder.name, updated_at: new Date().toISOString() }).eq("student_id", studentId);
      if (error) throw error;
      return json({ folderId: folder.id, folderName: folder.name });
    }
    if (body.action === "backup") {
      if (!connection.folder_id) throw new Error("Hãy tạo thư mục lưu trữ trước khi nộp bài.");
      const versionId = String(body.versionId || "");
      const { data: version } = await admin.from("submission_versions").select("id, submission_id, version_number, content_html, submitted_at, submitted_video_url, submitted_link_url, submissions!inner(student_id, class_task_id, class_tasks!inner(title, task_kind, source))").eq("id", versionId).eq("submissions.student_id", studentId).maybeSingle();
      if (!version) throw new Error("Không tìm thấy bài nộp thuộc tài khoản này.");
      const { data: existing } = await admin.from("student_google_drive_backups").select("status").eq("version_id", versionId).maybeSingle();
      if (existing?.status === "complete") return json({ backedUp: true, duplicate: true, documentUrl: connection.document_url });
      await admin.from("student_google_drive_backups").upsert({ version_id: versionId, student_id: studentId, status: "pending", updated_at: new Date().toISOString() });
      try {
        let documentId = connection.document_id;
        let documentUrl = connection.document_url;
        let tabId = "";
        const title = `${version.submissions.class_tasks.title} · Bản ${version.version_number}`.slice(0, 80);
        const bodyText = `${title}\nNộp lúc: ${new Date(version.submitted_at).toLocaleString("vi-VN")}\n\n${textFromHtml(version.content_html || "")}${version.submitted_video_url ? `\n\nVideo: ${version.submitted_video_url}` : ""}${version.submitted_link_url ? `\n\nLiên kết: ${version.submitted_link_url}` : ""}`;
        if (!documentId) {
          const doc = await google(access, "https://www.googleapis.com/drive/v3/files?fields=id,webViewLink", { method: "POST", body: JSON.stringify({ name: "IPU · Bài nộp của học viên", mimeType: "application/vnd.google-apps.document", parents: [connection.folder_id] }) });
          documentId = doc.id; documentUrl = doc.webViewLink || `https://docs.google.com/document/d/${documentId}/edit`;
          const created = await google(access, `https://docs.googleapis.com/v1/documents/${documentId}?includeTabsContent=true`);
          tabId = created.tabs?.[0]?.tabProperties?.tabId || "";
          const location = tabId ? { tabId, index: 1 } : { index: 1 };
          await google(access, `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests: [{ insertText: { location, text: bodyText } }] }) });
          await admin.from("student_google_drive_connections").update({ document_id: documentId, document_url: documentUrl, updated_at: new Date().toISOString() }).eq("student_id", studentId);
        } else {
          const added = await google(access, `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests: [{ addDocumentTab: { tabProperties: { title } } }] }) });
          tabId = added.replies?.[0]?.addDocumentTab?.tabProperties?.tabId || "";
          if (!tabId) throw new Error("Google Docs chưa trả về mã tab mới.");
          await google(access, `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests: [{ insertText: { location: { tabId, index: 1 }, text: bodyText } }] }) });
        }
        await admin.from("student_google_drive_backups").update({ status: "complete", document_id: documentId, tab_id: tabId, error_message: null, updated_at: new Date().toISOString() }).eq("version_id", versionId);
        return json({ backedUp: true, documentUrl });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Không thể sao lưu lên Google Drive.";
        await admin.from("student_google_drive_backups").update({ status: "failed", error_message: message.slice(0, 500), updated_at: new Date().toISOString() }).eq("version_id", versionId);
        throw error;
      }
    }
    if (body.action === "disconnect") {
      const { error } = await admin.from("student_google_drive_connections").delete().eq("student_id", studentId);
      if (error) throw error;
      return json({ disconnected: true });
    }
    return json({ error: "Thao tác không hợp lệ." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Không thể xử lý yêu cầu Google Drive." }, 400);
  }
});
