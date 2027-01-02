// Before a learner submits a Google Docs link, make sure the teacher will be
// able to open it. Pure flow with injected effects, so it can be unit tested:
//   check(url)        -> Promise<'open'|'restricted'|'not_found'|'unknown'|null>
//   ask(html, status) -> Promise<'recheck'|'anyway'|'cancel'>
// Returns true when the submission should go ahead.
//
// The check fails open: if the server cannot tell (status 'unknown', network
// error, function not deployed yet), the learner submits as before.

export const DOCS_ACCESS_MESSAGES = {
  restricted: {
    title: 'Giáo viên có thể chưa mở được bài của bạn',
    lead: 'Link Google Docs này đang bị giới hạn: người khác bấm vào sẽ thấy trang “Yêu cầu quyền truy cập”.',
  },
  not_found: {
    title: 'Không tìm thấy tài liệu Google Docs này',
    lead: 'Google báo link không tồn tại. Có thể link bị thiếu ký tự, hoặc tài liệu đã bị xoá.',
  },
};

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function docsAccessDialogHtml(status, url) {
  const message = DOCS_ACCESS_MESSAGES[status];
  if (!message) return '';
  const steps = status === 'restricted'
    ? `<ol class="docs-access-steps">
        <li>Mở tài liệu, bấm nút <b>Chia sẻ</b> (góc trên bên phải).</li>
        <li>Ở mục <b>Quyền truy cập chung</b>, đổi “Bị hạn chế” thành <b>Bất kỳ ai có đường liên kết</b>.</li>
        <li>Chọn quyền <b>Người nhận xét</b> (hoặc <b>Người chỉnh sửa</b>) để giáo viên chấm trực tiếp trên bài.</li>
        <li>Bấm <b>Xong</b>, rồi quay lại đây bấm <b>Kiểm tra lại</b>.</li>
      </ol>
      <p class="muted">Nếu bạn đã chia sẻ trực tiếp cho email của giáo viên, bạn có thể bấm “Vẫn nộp”.</p>`
    : '<p>Hãy mở tài liệu, sao chép lại link trên thanh địa chỉ rồi dán vào ô nộp bài.</p>';
  const anyway = status === 'restricted'
    ? '<button type="button" class="btn secondary" data-docs-access="anyway">Vẫn nộp</button>'
    : '';
  return `<h2>${message.title}</h2><p>${message.lead}</p>${steps}
    <p><a href="${escapeHtml(url)}" target="_blank" rel="noopener">Mở tài liệu <i class=ic-ext></i></a></p>
    <div class="modal-actions">
      <button type="button" class="btn secondary" data-docs-access="cancel">Để sau</button>
      ${anyway}
      <button type="button" class="btn primary" data-docs-access="recheck">Kiểm tra lại</button>
    </div>`;
}

export async function ensureGoogleDocShared({ url, check, ask, maxRounds = 5 }) {
  for (let round = 0; round < maxRounds; round += 1) {
    let status = null;
    try { status = await check(url); } catch { status = null; }
    if (status !== 'restricted' && status !== 'not_found') return true;
    const choice = await ask(docsAccessDialogHtml(status, url), status);
    if (choice === 'anyway' && status === 'restricted') return true;
    if (choice !== 'recheck') return false;
  }
  return false;
}
