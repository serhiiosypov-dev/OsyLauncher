(() => {
  let seen = true;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !seen });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => seen ? 'visible' : 'hidden' });
  window.osy?.on('window:seen', on => {
    if (seen === !!on) return;
    seen = !!on; document.dispatchEvent(new Event('visibilitychange'));
  });
  window.osyWhenSeen = work => document.addEventListener('visibilitychange', () => { if (seen) work(); else window.osyWhenSeen(work); }, { once: true });
})();
