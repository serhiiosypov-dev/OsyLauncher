(() => {
  let where = '', lastUrl = '', savedKey = '', draft = '', timer = 0, loading = 0, line = Promise.resolve(), drawn = '', turn = 0;
  const clean = error => String(error?.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
  const slimNow = () => $('#variant').value === 'slim', picture = () => cv.toDataURL('image/png'), key = () => `${slimNow()}|${picture()}`;
  const target = () => where === 'launcher' ? window.osyPlayer.look() : window.osyPlayer.real();
  const inLine = work => line = line.then(work).catch(error => { if (error?.message) say(window.osyT(clean(error))); });

  async function normal(url) {
    const img = await window.osySkin.load(url), w = img.naturalWidth, h = img.naturalHeight;
    if (w < 64 || w % 64 || (h !== w && h * 2 !== w)) throw new Error('Это не скин Minecraft: нужна картинка 64×64 или 64×32');
    const c = window.osySkin.unfold(img), g = c.getContext('2d', { willReadFrequently: true });
    const slim = h === w && g.getImageData(54, 20, 2, 12).data.every((v, i) => i % 4 !== 3 || v === 0);
    return { url: c.toDataURL('image/png'), slim };
  }

  const status = (text, busy) => { const el = $('#skinState'); el.textContent = window.osyT(text); el.classList.toggle('busy', !!busy); };
  async function put(dataUrl, slim, { keep = false } = {}) {
    status('Сохраняю…', true); lastUrl = dataUrl;
    try {
      const cape = where === 'launcher' ? '' : (await window.osyOutfit.capeOf(dataUrl).catch(() => null))?.toDataURL('image/png') || '';
      const res = await call('skin:put', { dataUrl, variant: slim ? 'slim' : 'classic', cape, where, keep, replace: keep ? draft : '' });
      if (keep && res.file !== draft) draft = res.fresh ? res.file : '';
      apply(res.state); window.osyPlayer.publish(); status('Сохранено'); return true;
    } catch (error) { status('Не сохранилось'); throw error; }
  }
  function touched() { if (loading || !savedKey) return; clearTimeout(timer); timer = setTimeout(check, 600); }
  function check() {
    timer = 0; if (loading) return; if (down || onFigure) { timer = setTimeout(check, 300); return; }
    if (key() === savedKey) return;
    inLine(async () => { const now = key(); if (loading || now === savedKey) return; savedKey = now; await put(picture(), slimNow(), { keep: true }); });
  }
  const flush = () => { if (timer) { clearTimeout(timer); check(); } return line; };
  async function load(url, slim) { loading++; try { $('#variant').value = slim ? 'slim' : 'classic'; await loadSkinToEditor(url); savedKey = key(); } finally { loading--; } }
  function follow() {
    where ||= state.look ? 'launcher' : 'all'; const t = target(); draw();
    if (t.skin === lastUrl || timer || loading) return; lastUrl = t.skin; draft = ''; load(t.skin, t.slim);
  }
  async function choose(url, slim, keep) { await flush(); return inLine(async () => { draft = ''; await load(url, slim); await put(keep ? picture() : url, slim, { keep }); draft = ''; sfx.ok(); if (state.playing && where === 'all') toast(window.osyT('Скин надет. В игре он сменится после перезахода в мир.')); }); }

  let shelf = [];
  async function draw() {
    if ($('#skin').hidden) return;
    const only = where === 'launcher', ms = state.account?.type === 'ms';
    document.querySelectorAll('#skinWhere button').forEach(b => { const on = b.dataset.where === where; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('#skinWhereNote').textContent = window.osyT(only ? 'Персонаж меняется в лаунчере у вас и у друзей. Ваш скин в Minecraft останется прежним.' : 'Скин меняется в лаунчере, в игре и у друзей с OsyLauncher.');
    $('#skinInGame').checked = state.skinInGame !== false; $('#skinInGameRow').hidden = only; $('#lookReset').hidden = !only || !state.look;
    $('#supload').hidden = only || !ms;
    const mine = await call('skins:list').catch(() => []), now = ++turn, worn = target().skin, ready = window.osyPlayer.ready().filter(url => !mine.some(s => s.url === url)); if (now !== turn) return;
    shelf = [...mine.map(s => ({ url: s.url, slim: s.variant === 'slim', file: s.file })), ...ready.map(url => ({ url, slim: false }))];
    const print = [ms, window.osyLocale(), ...shelf.map(s => s.file || s.url.length + s.url.slice(-30))].join(), box = $('#skinShelf'), label = window.osyT('Надеть');
    if (print !== drawn || !box.childElementCount) {
      drawn = print; const top = box.scrollTop, item = (s, i) => `<div class="shelf-item"><button data-wear="${i}" title="${label}" aria-label="${label}"><canvas width="36" height="50"></canvas></button>${s.file ? `<button class="shelf-x" data-skin-delete="${esc(s.file)}" title="${window.osyT('Удалить')}" aria-label="${window.osyT('Удалить')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10"/></svg></button>` : ''}</div>`;
      const tile = (what, icon, text) => `<div class="shelf-item add"><button data-add="${what}">${window.osyPixels.html(icon)}<span>${window.osyT(text)}</span></button></div>`;
      box.innerHTML = tile('file', 'folder', 'Из файла') + (ms ? tile('account', 'nametag', 'Из аккаунта') : '') + shelf.slice(0, mine.length).map(item).join('') + `<h3>${window.osyT('Готовые')}</h3>` + shelf.slice(mine.length).map((s, i) => item(s, i + mine.length)).join('');
      box.scrollTop = top; box.querySelectorAll('canvas').forEach((canvas, i) => window.osyPixels.mini(canvas, shelf[i].url, shelf[i].slim).catch(() => {}));
    }
    box.querySelectorAll('[data-wear]').forEach(b => b.parentElement.classList.toggle('on', shelf[b.dataset.wear].url === worn));
  }
  $('#skinShelf').onclick = async e => {
    const wear = e.target.closest('[data-wear]')?.dataset.wear, gone = e.target.closest('[data-skin-delete]')?.dataset.skinDelete, add = e.target.closest('[data-add]')?.dataset.add;
    if (gone) { if (!await askDelete(window.osyT('Удалить этот скин? Файл попадёт в корзину Windows.'))) return; try { await flush(); await call('skins:delete', gone); if (draft === gone) draft = ''; draw(); } catch {} return; }
    if (wear !== undefined) { const s = shelf[wear]; return choose(s.url, s.slim, false); }
    if (add === 'file') { const url = await call('skin:open').catch(() => null); if (!url) return; try { const s = await normal(url); await choose(s.url, s.slim, true); } catch (error) { say(window.osyT(clean(error))); sfx.err(); } }
    if (add === 'account') try { const s = await call('skin:fetch'), n = await normal(s.dataUrl); await choose(n.url, s.variant === 'slim', true); } catch {}
  };
  async function goTo(next) { if (next === where) return; await flush(); where = next; lastUrl = ''; follow(); }
  $('#skinWhere').onclick = e => { const next = e.target.closest('[data-where]')?.dataset.where; if (next) goTo(next); };
  $('#lookReset').onclick = async () => { await flush(); try { lastUrl = ''; apply(await call('look:clear')); sfx.ok(); toast(window.osyT('В лаунчере снова основной скин')); } catch {} };
  $('#skinInGame').onchange = async e => { try { apply(await call('skin:in-game', e.target.checked)); } catch {} };
  window.osyLook = { normal, touched, follow, draw, flush, goTo, where: () => where, draft: () => draft };
})();
