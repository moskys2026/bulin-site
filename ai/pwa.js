/* bulin PWA: register service worker + install prompt (2026-12-27) */
(function () {
  'use strict';
  var standalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    });
  }

  if (standalone) return;
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (sessionStorage.getItem('pwa-install-dismissed')) return;
    var btn = document.createElement('button');
    btn.id = 'pwa-install';
    btn.type = 'button';
    btn.innerHTML = '装到桌面 <span class="x" aria-label="关闭">✕</span>';
    btn.className = 'show';
    btn.addEventListener('click', function (ev) {
      if (ev.target.classList.contains('x')) {
        sessionStorage.setItem('pwa-install-dismissed', '1');
        btn.remove();
        return;
      }
      btn.remove();
      if (deferred) { deferred.prompt(); deferred = null; }
    });
    document.body.appendChild(btn);
  });
  window.addEventListener('appinstalled', function () {
    var btn = document.getElementById('pwa-install');
    if (btn) btn.remove();
  });
})();
