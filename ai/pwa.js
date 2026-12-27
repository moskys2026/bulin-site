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
  // Keep mobile install suggestions in the page flow, below the main actions.
  var mobile = window.matchMedia('(max-width: 1023px)');
  function mount(suggestion) {
    var host = mobile.matches && (document.querySelector('#p-home .inspiration') || document.querySelector('main'));
    (host || document.body).appendChild(suggestion);
  }
  if (mobile.addEventListener) mobile.addEventListener('change', function () {
    document.querySelectorAll('#pwa-install, #ios-guide').forEach(mount);
  });

  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    try { if (sessionStorage.getItem('pwa-install-dismissed')) return; } catch (e) {}
    if (document.getElementById('pwa-install')) return;
    var btn = document.createElement('div');
    btn.id = 'pwa-install';
    btn.className = 'show';
    btn.innerHTML = '<button type="button">装到桌面</button><button type="button" class="x" aria-label="关闭安装提示">✕</button>';
    btn.lastElementChild.addEventListener('click', function () {
      try { sessionStorage.setItem('pwa-install-dismissed', '1'); } catch (e) {}
      btn.remove();
    });
    btn.firstElementChild.addEventListener('click', function () {
      btn.remove();
      if (deferred) { deferred.prompt(); deferred = null; }
    });
    mount(btn);
  });
  window.addEventListener('appinstalled', function () {
    var btn = document.getElementById('pwa-install');
    if (btn) btn.remove();
  });

  // iOS Safari: guide to Add to Home Screen.
  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  if (!isIOS || !isSafari) return;
  try {
    var dismissed = Number(localStorage.getItem('ios-guide-dismissed') || 0);
    if (dismissed && Date.now() - dismissed < 7 * 24 * 3600 * 1000) return;
  } catch (e) {}
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (document.getElementById('ios-guide')) return;
      var box = document.createElement('div');
      box.id = 'ios-guide';
      box.innerHTML = '<img src="/icons/apple-touch-icon.png" alt="">' +
        '<div class="ios-guide-text"><strong>把 bro 小站装到桌面</strong>' +
        '<span>点 Safari 底部「分享」→「添加到主屏幕」，全屏打开无地址栏。</span></div>' +
        '<button type="button" class="ios-guide-x" aria-label="关闭">✕</button>';
      box.querySelector('.ios-guide-x').addEventListener('click', function () {
        try { localStorage.setItem('ios-guide-dismissed', String(Date.now())); } catch (e) {}
        box.remove();
      });
      mount(box);
    }, 1200);
  });
})();
