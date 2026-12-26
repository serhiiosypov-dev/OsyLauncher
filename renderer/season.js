(() => {
  const wear = winter => {
    for (const img of document.querySelectorAll('[data-logo]')) {
      const base = +img.dataset.logo, file = k => `logo/${base * k}${winter ? '-winter' : ''}.png`;
      img.srcset = [1, 1.25, 1.5, 2, 3].map(k => `${file(k)} ${k}x`).join(', '); img.src = file(1);
    }
    document.documentElement.classList.toggle('winter-logo', winter);
  };
  wear(new URLSearchParams(location.search).get('season') === 'winter');
  window.osy?.on('season', winter => wear(!!winter));
})();
