// IPU — kiểm tra một link Google Docs đã mở quyền "Bất kỳ ai có đường liên kết" chưa.
//
// Học viên nộp bài Writing bằng link Google Docs; nếu tài liệu chưa mở quyền,
// giáo viên bấm vào chỉ thấy trang "Yêu cầu quyền truy cập". Hàm này hỏi Google
// như một người lạ (không đăng nhập) để biết link có mở được không, rồi chỉ trả
// về kết luận — không đọc, không lưu nội dung bài.
//
// Kết quả `status`:
//   open        — ai có link cũng mở được (đúng cách chia sẻ mong muốn)
//   restricted  — tài liệu có thật nhưng bị giới hạn (chưa mở quyền, hoặc chỉ chia sẻ cho vài email)
//   not_found   — Google báo không có tài liệu này (link sai, đã xoá)
//   unknown     — không kết luận được (Google đổi cách trả lời, hết thời gian chờ…): web cho nộp bình thường
//
// Một file, không thư viện ngoài: dán thẳng vào Supabase Dashboard → Edge Functions.
// Gọi bằng POST { url } kèm phiên đăng nhập IPU (Authorization: Bearer <access token>).

export type DocAccessStatus = 'open' | 'restricted' | 'not_found' | 'unknown';

const DOC_URL = /^https:\/\/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]{10,})(?:[/?#]|$)/;

export function googleDocIdOf(value: unknown): string | null {
  const match = DOC_URL.exec(String(value ?? '').trim());
  return match ? match[1] : null;
}

// Classify Google's answer to an anonymous export request.
export function classifyDocResponse(status: number, location: string | null): DocAccessStatus {
  if (status === 404 || status === 410) return 'not_found';
  if (status === 401 || status === 403) return 'restricted';
  if (status === 200) return 'open';
  if (status >= 300 && status < 400 && location) {
    let host = '';
    try { host = new URL(location, 'https://docs.google.com').hostname; } catch { return 'unknown'; }
    if (host === 'accounts.google.com' || host.endsWith('.accounts.google.com')) return 'restricted';
    if (host.endsWith('.googleusercontent.com')) return 'open';
  }
  return 'unknown';
}

export async function checkGoogleDocAccess(
  docId: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<DocAccessStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`https://docs.google.com/document/d/${docId}/export?format=txt`, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'IPU-docs-access-check' },
    });
    // Never read the document body.
    await response.body?.cancel().catch(() => {});
    return classifyDocResponse(response.status, response.headers.get('Location'));
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

// ---- HTTP ---------------------------------------------------------------------

const knownSiteOrigins = [
  'https://ieltspowerup-png.github.io',
  'https://ipu-ielts-power-up-v3.damdutri1999.chatgpt.site',
];
const env = (key: string) => (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(key) || '';

function corsHeadersFor(request: Request): Record<string, string> {
  const allowed = new Set([
    ...knownSiteOrigins,
    ...env('IPU_SITE_ORIGIN').split(',').map((value) => {
      try { return new URL(value.trim()).origin; } catch { return ''; }
    }).filter(Boolean),
  ]);
  const origin = request.headers.get('Origin') || '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (allowed.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

// Only signed-in IPU users may use the check, so it cannot serve as an open proxy.
async function isSignedIn(request: Request): Promise<boolean> {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const url = env('SUPABASE_URL');
  const apikey = env('SUPABASE_ANON_KEY') || request.headers.get('apikey') || '';
  if (!token || !url || !apikey) return false;
  try {
    const response = await fetch(`${url}/auth/v1/user`, { headers: { apikey, Authorization: `Bearer ${token}` } });
    return response.ok;
  } catch {
    return false;
  }
}

export async function handleRequest(request: Request): Promise<Response> {
  const cors = corsHeadersFor(request);
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Phương thức không hợp lệ.' }, 405);
  if (!(await isSignedIn(request))) return json({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
  const input = await request.json().catch(() => ({}));
  const docId = googleDocIdOf((input as { url?: unknown })?.url);
  if (!docId) return json({ error: 'Link Google Docs không hợp lệ.' }, 400);
  return json({ status: await checkGoogleDocAccess(docId) });
}

const deno = (globalThis as { Deno?: { serve(handler: (request: Request) => Promise<Response>): unknown } }).Deno;
if (deno?.serve) deno.serve(handleRequest);
