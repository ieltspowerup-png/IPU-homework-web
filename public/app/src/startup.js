// This deliberately has no static imports.  If a browser has a stale or
// partially cached module, the failure stays inside this try/catch instead of
// producing a blank white page before IPU can render anything.
const root = document.querySelector('#app');

const loadingCopy = {
  student: {
    quotes: [
      'Deadline còn đó, nhưng panic thì không cần. Mình vào học từng bước nhé!',
      'IELTS 8.0 không chạy mất đâu — hôm nay mình chỉ cần tiến thêm một chút.',
      'Mỗi bài nộp là một bước lên núi. IPU đang tìm đúng chặng cho bạn đây!'
    ]
  },
  staff: {
    quotes: [
      'Việc nhiều cứ chia nhỏ; IPU đang xếp đúng lớp, đúng việc cho bạn đây.',
      'Cà phê tinh thần đã pha. Mình chuẩn bị xử lý từng việc thật gọn nhé!',
      'Hít một hơi, mở đúng màn hình, rồi chinh phục từng đầu việc. Bạn làm được!'
    ]
  },
  generic: {
    quotes: [
      'Chờ một chút nhé — mình sắp bắt đầu rồi!',
      'Sẵn sàng nạp thêm một chút năng lượng IPU chưa?'
    ]
  }
};
const loadingContentFor = role => role === 'student' ? loadingCopy.student : role ? loadingCopy.staff : loadingCopy.generic;
const stopQuoteRotation = target => {
  if (target?._ipuQuoteTimer) window.clearInterval(target._ipuQuoteTimer);
  if (target) delete target._ipuQuoteTimer;
};
const loaderMarkup = quote => `<main class="ipu-login-loader" role="status" aria-live="polite"><section class="ipu-login-loader-card"><p class="ipu-loader-eyebrow">CHỜ MỘT CHÚT NHÉ</p><blockquote class="ipu-login-loader-quote" data-loader-quote>“${quote}”</blockquote><span class="ipu-loader-bar" aria-hidden="true"><i></i></span></section></main>`;
const renderLoader = (target, role) => {
  stopQuoteRotation(target);
  const quotes = loadingContentFor(role).quotes;
  let quoteIndex = Math.floor(Math.random() * quotes.length);
  target.innerHTML = loaderMarkup(quotes[quoteIndex]);
  if (quotes.length > 1) {
    target._ipuQuoteTimer = window.setInterval(() => {
      if (!target.isConnected) return stopQuoteRotation(target);
      quoteIndex = (quoteIndex + 1) % quotes.length;
      const quote = target.querySelector('[data-loader-quote]');
      if (!quote) return stopQuoteRotation(target);
      quote.classList.add('is-changing');
      window.setTimeout(() => {
        if (!target.isConnected || !quote.isConnected) return;
        quote.textContent = `“${quotes[quoteIndex]}”`;
        quote.classList.remove('is-changing');
      }, 180);
    }, 5500);
  }
};
const roleFromUrl = () => new URLSearchParams(window.location.search).get('role');
const renderBootLoading = role => {
  renderLoader(root, role);
  root.setAttribute('aria-busy', 'true');
};
renderBootLoading(roleFromUrl());
window.ipuShowLoginLoading = role => {
  let overlay = document.querySelector('#ipu-login-loading-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'ipu-login-loading-overlay';
    overlay.className = 'ipu-login-loading-overlay';
    document.body.append(overlay);
  }
  renderLoader(overlay, role);
};
window.ipuHideLoginLoading = () => {
  const overlay = document.querySelector('#ipu-login-loading-overlay');
  stopQuoteRotation(overlay);
  overlay?.remove();
};

const renderBootError = error => {
  stopQuoteRotation(root);
  console.error('IPU startup error:', error);
  const detail = error instanceof Error ? error.message : String(error || 'Unknown startup error');
  root.innerHTML = `<main class="login-shell"><section class="login-card"><p class="eyebrow">IPU / KẾT NỐI</p><h1>IPU chưa thể mở</h1><p>Trang vừa gặp lỗi khi khởi động. Dữ liệu của bạn vẫn an toàn trên IPU.</p><p class="muted" style="font-size:.8rem;word-break:break-word">${detail.replace(/[<>&]/g, char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[char]))}</p><button class="btn primary" type="button" id="ipu-retry">Tải lại trang</button></section></main>`;
  root.setAttribute('aria-busy', 'false');
  document.querySelector('#ipu-retry')?.addEventListener('click', () => window.location.reload());
};

try {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  const [prototypeModule, certificateModule, authModule] = await Promise.all([
    import('./prototype.js?v=239'),
    import('./certificate.js?v=11'),
    import('./supabase-auth.js?v=34'),
  ]);
  const { createPrototype } = prototypeModule;
  const { drawCertificate, downloadCertificate } = certificateModule;
  const { createIpuAuthBridge } = authModule;
  const authBridge = await createIpuAuthBridge();
  const authenticatedAccount = await authBridge.restoreSession?.();
  if (authenticatedAccount) renderBootLoading(authenticatedAccount.role);
  // Code riêng của Tư vấn viên (CRM…), Team học thuật (giáo án…) và Giáo viên (chấm bài…) chỉ tải cho tài khoản có vai trò
  // đó, hoặc khi chạy demo (không có Supabase, đổi vai trò ngay trong trang). Đăng nhập thật luôn tải lại trang,
  // nên học viên ở màn hình đăng nhập không phải tải các file này.
  const accountRoles = authenticatedAccount?.roles?.length ? authenticatedAccount.roles : [authenticatedAccount?.role];
  const needsAdvisor = !authBridge?.enabled || accountRoles.includes('advisor');
  const needsAcademic = !authBridge?.enabled || accountRoles.includes('academic');
  const needsTeacher = !authBridge?.enabled || accountRoles.includes('teacher');
  const [liveDomainData, advisorModule, academicModule, teacherModule] = await Promise.all([
    authenticatedAccount ? authBridge.loadDomainData?.(authenticatedAccount) : null,
    needsAdvisor ? import('./advisor-crm.js?v=4') : null,
    needsAcademic ? import('./academic.js?v=2') : null,
    needsTeacher ? import('./teacher.js?v=4') : null,
  ]);
  stopQuoteRotation(root);
  createPrototype(root, { drawCertificate, downloadCertificate }, authBridge, authenticatedAccount, liveDomainData, { advisor: advisorModule, academic: academicModule, teacher: teacherModule });
  root.setAttribute('aria-busy', 'false');

  if (authenticatedAccount) {
    let refreshTimer = null;
    let refreshInFlight = false;
    let refreshPending = false;
    // Every automatic reload downloads the whole permission-scoped domain from
    // Supabase, which is billed as egress.  Keep the fallback poll slow and
    // enforce a minimum gap between automatic reloads (poll, tab return and
    // Realtime signals).  User-initiated mutations reload on their own and are
    // not delayed by these limits.
    const POLL_INTERVAL_MS = 120000;
    const MIN_POLL_GAP_MS = 90000;
    const MIN_REALTIME_GAP_MS = 20000;
    let lastLoadAt = Date.now();
    const reloadLiveData = window.ipuReloadLiveData;
    if (typeof reloadLiveData === 'function') {
      window.ipuReloadLiveData = async (...args) => {
        try { return await reloadLiveData(...args); }
        finally { lastLoadAt = Date.now(); }
      };
    }
    const runRefresh = async () => {
      if (refreshInFlight) {
        // Keep the latest server state request instead of dropping Realtime
        // events that arrive while the previous snapshot is still loading.
        refreshPending = true;
        return;
      }
      refreshInFlight = true;
      try { await window.ipuReloadLiveData?.({ renderView:Boolean(window.ipuShouldRenderRealtime?.()) }); }
      catch { /* The next Realtime event, poll, or tab-focus retries. */ }
      finally {
        refreshInFlight = false;
        if (refreshPending) {
          refreshPending = false;
          refreshFromSupabase();
        }
      }
    };
    const refreshFromSupabase = () => {
      // This tab just wrote and is already reloading (or has just reloaded):
      // the Realtime echo of its own write would only repeat that full read.
      if (window.ipuMutationReloadPending) return;
      if (refreshInFlight) {
        refreshPending = true;
        return;
      }
      window.clearTimeout(refreshTimer);
      const wait = Math.max(180, lastLoadAt + MIN_REALTIME_GAP_MS - Date.now());
      refreshTimer = window.setTimeout(runRefresh, wait);
    };
    const refreshFromPoll = () => {
      // A poll is only a fallback. Do not queue another full-domain read when
      // a slow snapshot is already running, or when a recent one just finished.
      if (refreshInFlight || Date.now() - lastLoadAt < MIN_POLL_GAP_MS) return;
      refreshFromSupabase();
    };
    const unsubscribe = authBridge.subscribeDomainChanges?.(refreshFromSupabase);
    // Slow fallback so an idle open tab still catches up if this project's
    // Postgres publication is not emitting Realtime events.  It runs only in
    // visible tabs; returning to a hidden tab also refreshes (see below).
    // Máy chủ riêng hỏi số phiên bản thay cho hai lối dự phòng này (tải lại toàn bộ, tốn băng thông).
    const livePoll = authBridge.versionedChanges ? null : window.setInterval(() => {
      if (!document.hidden && window.ipuShouldRenderRealtime?.()) refreshFromPoll();
    }, POLL_INTERVAL_MS);
    const refreshWhenVisible = () => {
      if (!document.hidden && window.ipuShouldRenderRealtime?.()) refreshFromPoll();
    };
    if (!authBridge.versionedChanges) document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('pagehide', () => {
      window.clearInterval(livePoll);
      window.clearTimeout(refreshTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      unsubscribe?.();
    }, { once:true });
  }
} catch (error) {
  renderBootError(error);
}
