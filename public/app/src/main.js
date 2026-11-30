import { createPrototype } from './prototype.js?v=200';
import { drawCertificate, downloadCertificate } from './certificate.js?v=10';
import { createIpuAuthBridge } from './supabase-auth.js?v=18';

// Keep startup compatible with Edge and prevent a loading exception from ever
// leaving an empty application shell.
const root = document.querySelector('#app');
const renderBootError = error => {
  console.error('IPU startup error:', error);
  root.innerHTML = `<main class="login-shell"><section class="login-card"><p class="eyebrow">IPU / KẾT NỐI</p><h1>IPU chưa thể mở</h1><p>Trang vừa gặp lỗi khi khởi động. Dữ liệu của bạn vẫn an toàn trên IPU.</p><button class="btn primary" type="button" id="ipu-retry">Tải lại trang</button></section></main>`;
  document.querySelector('#ipu-retry')?.addEventListener('click', () => window.location.reload());
};

try {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  // Positional scrolling is supported across all target browsers.
  window.scrollTo(0, 0);

  const authBridge = await createIpuAuthBridge();
  const authenticatedAccount = await authBridge.restoreSession?.();
  // Business data is always read from the permission-scoped Supabase domain.
  const liveDomainData = authenticatedAccount ? await authBridge.loadDomainData?.(authenticatedAccount) : null;
  createPrototype(root, { drawCertificate, downloadCertificate }, authBridge, authenticatedAccount, liveDomainData);

  if (authenticatedAccount) {
    let refreshTimer = null;
    const refreshFromSupabase = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(async () => {
        try { await window.ipuReloadLiveData?.({ renderView:false }); } catch { /* The next permitted refresh retries. */ }
      }, 180);
    };
    authBridge.subscribeDomainChanges?.(refreshFromSupabase);
  }
} catch (error) {
  renderBootError(error);
}
