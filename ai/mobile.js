/* Small-screen presentation only. No data requests or form values. */
(() => {
  'use strict';
  const root = document.documentElement;
  const mobile = matchMedia('(max-width: 1023px)');
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const settings = document.querySelector('#appearance');
  const themeMeta = document.querySelector('meta[name=theme-color]');
  const defaultColor = themeMeta?.content;
  const preference = 'bro.appearance';
  const vv = window.visualViewport;
  const app = document.querySelector('.app');
  const topButton = document.getElementById('bro-top');
  let scheme = 'auto';
  let frame = 0;
  let previousHeight = 0;
  let previousWidth = 0;
  let keyboardWasOpen = false;

  function loadScheme() {
    try { scheme = localStorage.getItem(preference) || 'auto'; } catch {}
    if (!['auto', 'dark', 'light'].includes(scheme)) scheme = 'auto';
  }

  function paint() {
    const dark = scheme === 'dark' || (scheme === 'auto' && systemDark.matches);
    if (mobile.matches) root.dataset.appearance = dark ? 'dark' : 'light';
    else delete root.dataset.appearance;
    if (themeMeta) themeMeta.content = mobile.matches ? (dark ? '#1e1c1a' : '#ffffff') : defaultColor;
    if (!settings) return;
    settings.hidden = !mobile.matches;
    for (const button of settings.querySelectorAll('[data-scheme]')) {
      button.setAttribute('aria-pressed', String(button.dataset.scheme === scheme));
    }
  }

  settings?.addEventListener('click', event => {
    const choice = event.target.closest('[data-scheme]');
    if (!choice) return;
    scheme = choice.dataset.scheme;
    try { localStorage.setItem(preference, scheme); } catch {}
    paint();
  });

  // Reuse the original scroll-to-top button without floating over feed actions.
  function layout() {
    if (topButton && app) {
      if (mobile.matches) app.querySelector('.utilities').before(topButton);
      else if (topButton.parentNode !== document.body) document.body.append(topButton);
    }
    paint();
    queueFit();
  }

  // Android may resize the layout viewport. iOS can instead pan a smaller
  // visual viewport. Use its actual bounds once, never subtract keyboard height.
  function fit() {
    frame = 0;
    const field = document.activeElement;
    const typing = mobile.matches && field?.matches('input:not([type=file]), textarea, [contenteditable=true]');
    const zoomed = vv && Math.abs(vv.scale - 1) > 0.02;
    const height = Math.round(vv?.height || innerHeight);
    if (!typing || previousWidth !== innerWidth) {
      previousWidth = innerWidth;
      previousHeight = innerHeight;
      keyboardWasOpen = false;
    }
    if (!typing || zoomed) {
      root.style.removeProperty('--visible-height');
      root.style.removeProperty('--visible-top');
      root.classList.remove('editing');
      return;
    }
    // Android's Back can dismiss the IME without blurring the field.
    // Restore the navigation after an observed shrink and recovery.
    if (app) {
      const shrunk = Math.max(innerHeight, previousHeight) - height > 100;
      if (shrunk || keyboardWasOpen) document.body.classList.toggle('typing', shrunk);
      keyboardWasOpen = shrunk;
    }
    const top = Math.round(vv?.offsetTop || 0);
    root.style.setProperty('--visible-height', height + 'px');
    root.style.setProperty('--visible-top', top + 'px');
    root.classList.add('editing');
    // Only move the relevant scroller, preserving other tabs and the reading position.
    if (field.closest('#bro-chat')) return;
    const scroller = field.closest('.sheet .body, .panel');
    const box = scroller?.getBoundingClientRect();
    const lower = Math.min(top + height, box?.bottom ?? Infinity) - 12;
    const upper = Math.max(top, box?.top ?? 0) + 12;
    const r = field.getBoundingClientRect();
    const delta = r.top < upper || r.height > lower - upper ? r.top - upper : Math.max(0, r.bottom - lower);
    if (Math.abs(delta) > 1) {
      if (scroller) scroller.scrollTop += delta;
      else window.scrollBy(0, delta);
    }
  }
  function queueFit() {
    if (!frame) frame = requestAnimationFrame(fit);
  }

  loadScheme();
  layout();
  for (const [query, handler] of [[mobile, layout], [systemDark, paint]]) {
    if (query.addEventListener) query.addEventListener('change', handler);
    else query.addListener(handler);
  }
  window.addEventListener('pageshow', () => { loadScheme(); paint(); queueFit(); });
  if (!app && !document.querySelector('input, textarea')) return;
  document.addEventListener('focusin', queueFit);
  document.addEventListener('focusout', queueFit);
  window.addEventListener('resize', queueFit);
  vv?.addEventListener('resize', queueFit);
  vv?.addEventListener('scroll', queueFit);
})();
