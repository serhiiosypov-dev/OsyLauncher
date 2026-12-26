(() => {
  const q = s => document.querySelector(s);
  const KEY = 'osy-profile-data';
  const FRAMES = { none: 'Без рамки', oak: 'Дуб', gold: 'Золото', diamond: 'Алмаз', emerald: 'Изумруд', redstone: 'Редстоун', amethyst: 'Аметист', ender: 'Эндер' };
  const SITES = [['youtube.com', 'YouTube', '#e0403a'], ['youtu.be', 'YouTube', '#e0403a'], ['tiktok.com', 'TikTok', '#2b2b2f'], ['t.me', 'Telegram', '#3b94d4'], ['vk.com', 'VK', '#3f7bd1'], ['twitch.tv', 'Twitch', '#8657d6'], ['discord.gg', 'Discord', '#5b66d8'], ['discord.com', 'Discord', '#5b66d8'], ['instagram.com', 'Instagram', '#c9467f'], ['x.com', 'X', '#2b2b2f'], ['twitter.com', 'X', '#2b2b2f'], ['github.com', 'GitHub', '#3a3f47'], ['steamcommunity.com', 'Steam', '#37506b'], ['spotify.com', 'Spotify', '#3a9c55'], ['boosty.to', 'Boosty', '#d9643c'], ['modrinth.com', 'Modrinth', '#2f9c5c'], ['curseforge.com', 'CurseForge', '#d66a37'], ['facebook.com', 'Facebook', '#3f6fc4'], ['reddit.com', 'Reddit', '#d95a30']];
  const DEFAULTS = { name: '', status: '', bio: '', country: '', banner: 'biome:plains', accent: '', frame: 'none', links: [], showHours: true, showBuilds: true, showAch: true, showStats: true };
  const BADGES = [
    ['first', 'compass', 'Первые шаги', 'Сыграть в первый раз'],
    ['builds', 'chest', 'Коллекционер', 'Завести три сборки'],
    ['week', 'calendar', 'Каждый день', 'Играть семь дней подряд'],
    ['marathon', 'clock', 'Марафонец', 'Провести в игре 100 часов'],
    ['friends', 'heads', 'Душа компании', 'Добавить пятерых друзей'],
    ['sniper', 'snowball', 'Снежный снайпер', 'Попасть снежком в человечка 25 раз'],
    ['hunter', 'trophy', 'Охотник за достижениями', 'Получить 50 достижений'],
    ['miner', 'pickaxe', 'Шахтёр', 'Добыть 10 000 блоков'],
    ['diamond', 'diamond', 'Алмазный', 'Добыть 64 алмаза'],
    ['traveler', 'boots', 'Путешественник', 'Пройти 100 км'],
    ['stars', 'star', 'Звездочёт', 'Поймать 10 падающих звёзд'],
    ['guard', 'creeper', 'Охотник на мобов', 'Победить 10 мобов в «Копать и строить»'],
  ];
  const FRAMES_ACH = ['task', 'goal', 'challenge'];
  const STATS = [['b', 'pickaxe', 'Блоков добыто'], ['k', 'sword', 'Мобов побеждено'], ['m', 'boots', 'Пройдено'], ['d', 'diamond', 'Алмазов добыто'], ['f', 'fish', 'Рыбы поймано'], ['x', 'skull', 'Смертей']];
  const snowHits = () => Number(localStorage.getItem('osy-snow-hits')) || 0;
  const color = (value, fallback = '') => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
  const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f‪-‮⁦-⁩]/g, ' ').trim().slice(0, max);
  const picture = (value, max) => typeof value === 'string' && value.length <= max && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '';

  function parseLink(input) {
    const value = text(input, 200);
    if (!value || /^(?!https?:)[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null;
    if (/\s/.test(value) || !/[a-z0-9-]\.[a-z]{2,}/i.test(value)) return { plain: value };
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value.replace(/^http:/i, 'https:') : `https://${value}`);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      const host = url.hostname.replace(/^www\./, ''), site = SITES.find(([domain]) => host === domain || host.endsWith('.' + domain));
      return { url: url.href, host, site: site?.[1] || host, color: site?.[2] || '' };
    } catch { return null; }
  }
  const cleanLinks = list => (Array.isArray(list) ? list : []).slice(0, 8).map(item => ({ t: text(item?.t, 32), u: text(item?.u, 200) })).filter(item => parseLink(item.u));

  function own() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
    if (!saved.links && saved.social) {
      const s = saved.social;
      saved.links = [s.github && { t: '', u: `github.com/${s.github}` }, s.twitter && { t: '', u: `x.com/${s.twitter}` }, s.spotify && { t: '', u: `open.spotify.com/user/${s.spotify}` }, s.discord && { t: 'Discord', u: s.discord }].filter(Boolean);
    }
    const data = { ...DEFAULTS, ...saved };
    data.links = cleanLinks(data.links);
    if (!FRAMES[data.frame]) data.frame = 'none';
    return data;
  }
  const mySkin = () => state.s && q ? (state.skin || window.osySkin.starter(state.account?.name || 'Osy')) : '';
  const myLook = () => state.look?.skin ? { skin: state.look.skin, slim: state.look.variant === 'slim' } : { skin: mySkin(), slim: state.skinVariant === 'slim' };
  const myName = data => data.name || state.account?.name || state.s?.socialUsername || window.osyT('Игрок');
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const myWeek = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return Number(state.playLog?.[dayKey(d)]) || 0; });
  const summary = () => window.osyAchSummary?.() || null;
  function myStats() {
    const s = summary()?.stats; if (!s) return null;
    return { b: Math.round(s.blocks), k: Math.round(s.kills), m: Math.round(s.meters), d: Math.round(s.diamonds), f: Math.round(s.fish), x: Math.round(s.deaths) };
  }
  function myAch(limit = 6) {
    const sum = summary(); if (!sum) return null;
    return { n: sum.done, of: sum.of, s: (window.osyAchShowcase?.(limit) || []).map(a => ({ t: a.title, d: a.desc, f: a.frame, i: a.icon || '', p: !!a.pinned })) };
  }
  function myBadges() {
    const s = summary()?.stats || {}, yard = window.osyYardStats?.() || {}, hours = state.profiles.reduce((sum, p) => sum + (p.playSeconds || 0), 0);
    let run = 0, best = 0, prev = 0;
    for (const day of Object.keys(state.playLog || {}).filter(k => state.playLog[k] >= 60).sort()) {
      const t = new Date(`${day}T12:00:00`).getTime();
      run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t;
    }
    const has = {
      first: state.profiles.some(p => p.launches > 0 || p.playSeconds > 0), builds: state.profiles.length >= 3, week: best >= 7, marathon: hours >= 360000,
      friends: socialItems.filter(f => f.kind === 'friend').length >= 5, sniper: snowHits() >= 25, hunter: (summary()?.done || 0) >= 50,
      miner: s.blocks >= 10000, diamond: s.diamonds >= 64, traveler: s.meters >= 100000,
      stars: yard.stars >= 10, guard: yard.mobs >= 10,
    };
    let kept = []; try { kept = JSON.parse(localStorage.getItem('osy-badges')) || []; } catch {}
    const got = BADGES.filter(([id]) => has[id] || kept.includes(id)).map(([id]) => id);
    if (got.length !== kept.length) localStorage.setItem('osy-badges', JSON.stringify(got));
    return got;
  }

  const small = { avatar: '', banner: '', key: '' };
  async function shrink(url, width, height, quality, type = 'image/jpeg') {
    const img = await window.osySkin.load(url), canvas = document.createElement('canvas'), scale = Math.max(width / img.width, height / img.height);
    canvas.width = width; canvas.height = height;
    const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(img, (width - img.width * scale) / 2, (height - img.height * scale) / 2, img.width * scale, img.height * scale);
    return canvas.toDataURL(type, quality);
  }
  async function prepareCard() {
    const key = [state.avatar, state.banner].map(v => `${v?.length || 0}${v?.slice(-24) || ''}`).join();
    if (key === small.key) return;
    small.key = key;
    small.avatar = state.avatar ? await shrink(state.avatar, 64, 64, .85, 'image/webp').catch(() => '') : '';
    small.banner = state.banner ? await shrink(state.banner, 720, 240, .62).catch(() => '') : '';
    for (const [w, h, k] of [[600, 200, .55], [480, 160, .5], [360, 120, .45]]) if (small.banner.length > 40000) small.banner = await shrink(state.banner, w, h, k).catch(() => '');
    publish();
  }
  function builds() { return state.profiles.filter(p => p.playSeconds >= 60).sort((a, b) => b.playSeconds - a.playSeconds); }
  function lookAt() {
    const now = [state.account?.name, state.skinVariant, state.skin?.length, state.skin?.slice(-60), state.look?.variant, state.look?.skin?.length, state.look?.skin?.slice(-60)].join('|'); let was = {}; try { was = JSON.parse(localStorage.getItem('osy-look-at')) || {}; } catch {}
    if (was.k !== now) { was = { k: now, at: Math.max(Date.now(), (was.at || 0) + 1) }; localStorage.setItem('osy-look-at', JSON.stringify(was)); } return was.at;
  }
  function card() {
    if (!state.s) return null;
    const data = own();
    return {
      status: data.status, bio: data.bio, country: data.country, banner: data.banner, accent: data.accent, frame: data.frame, links: data.links,
      avatar: small.avatar, bannerImg: data.banner === 'image' ? small.banner : '', skin: state.skin && state.skin.length < 24000 ? state.skin : '', slim: state.skinVariant === 'slim', look: state.look?.skin && state.look.skin.length < 24000 ? { skin: state.look.skin, slim: state.look.variant === 'slim' } : null, lookAt: lookAt(), mc: state.account?.name || '',
      hours: data.showHours ? state.profiles.reduce((sum, p) => sum + (p.playSeconds || 0), 0) : null, week: data.showHours ? myWeek() : null,
      top: data.showHours && data.showBuilds ? builds().slice(0, 3).map(p => ({ n: p.name.slice(0, 48), s: p.playSeconds, b: window.osyScene.biomeOf(p) })) : [],
      ach: data.showAch ? (a => a && { n: a.n, s: a.s.map(x => ({ ...x, i: x.i.length <= 4000 ? x.i : '', p: x.p ? 1 : 0 })) })(myAch()) : null,
      stats: data.showStats ? myStats() : null,
      badges: myBadges(),
      yard: window.osyYardSummary?.() || null,
    };
  }
  function cleanCard(raw) {
    const num = (value, max) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
    return {
      nick: text(raw.nick, 24) || 'Игрок', mc: /^\w{1,16}$/.test(raw.mc || '') ? raw.mc : '', status: text(raw.status, 64), bio: text(raw.bio, 256), country: text(raw.country, 32),
      banner: raw.banner === 'image' ? 'image' : /^biome:\w{2,12}$/.test(raw.banner || '') ? raw.banner : DEFAULTS.banner, bannerImg: picture(raw.bannerImg, 90000),
      accent: color(raw.accent), frame: FRAMES[raw.frame] ? raw.frame : 'none', links: cleanLinks(raw.links), avatar: picture(raw.avatar, 30000), skin: picture(raw.skin, 24000), slim: raw.slim === true, look: raw.look && typeof raw.look === 'object' && picture(raw.look.skin, 24000) ? { skin: picture(raw.look.skin, 24000), slim: raw.look.slim === true } : null, lookAt: num(raw.lookAt, 1e14),
      hours: raw.hours === null || raw.hours === undefined ? null : num(raw.hours, 4e8), week: Array.isArray(raw.week) ? raw.week.slice(0, 7).map(v => num(v, 86400)) : null,
      top: (Array.isArray(raw.top) ? raw.top : []).slice(0, 3).map(t => ({ n: text(t?.n, 48), s: num(t?.s, 4e8), b: window.osyScene.BIOMES[t?.b] ? t.b : 'plains' })),
      ach: raw.ach && typeof raw.ach === 'object' ? { n: num(raw.ach.n, 1e5), s: (Array.isArray(raw.ach.s) ? raw.ach.s : []).slice(0, 6).map(a => ({ t: text(a?.t, 80), d: text(a?.d, 200), f: FRAMES_ACH.includes(a?.f) ? a.f : 'task', i: /^data:image\/png;base64,[A-Za-z0-9+/=]{1,4000}$/.test(a?.i || '') ? a.i : '', p: a?.p === 1 })).filter(a => a.t) } : null,
      stats: raw.stats && typeof raw.stats === 'object' ? Object.fromEntries(STATS.map(([k]) => [k, num(raw.stats[k], 1e12)])) : null,
      badges: (Array.isArray(raw.badges) ? raw.badges : []).filter(id => BADGES.some(b => b[0] === id)).slice(0, BADGES.length),
      yard: cleanYard(raw.yard),
    };
  }
  function cleanYard(y) {
    if (!y || typeof y !== 'object') return null;
    const rows = (list, max, size) => (Array.isArray(list) ? list : []).slice(0, max).filter(a => Array.isArray(a) && a.length >= 2 && a.length <= size && a.every(n => Number.isFinite(n) && Math.abs(n) < 1e4)).map(a => a.map(Math.round));
    return { t: rows(y.t, 30, 3), l: y.l ? 1 : 0, tr: y.tr ? 1 : 0 };
  }
  window.osyProfileCard = card; window.osyCleanCard = cleanCard;
  let publishTimer, published = '';
  const friendLook = f => f.card?.look?.skin ? { skin: f.card.look.skin, slim: !!f.card.look.slim } : { skin: f.card?.skin || window.osySkin.starter(f.card?.mc || f.nick), slim: !!f.card?.slim };
  function publish() {
    if (state.s) window.osySocial?.shareLook?.();
    clearTimeout(publishTimer);
    publishTimer = setTimeout(() => { const next = JSON.stringify(card()); if (next === published) return; const first = !published; published = next; if (!first || window.osySocial?.connected) window.osySocial?.refreshCard?.(); }, 1500);
  }

  let view = null, draft = null, bannerScene = null, bannerYard = null, bannerFolk = null;
  const friendNow = () => view && (socialItems.find(f => f.id === view.id) || view);
  const frameBox = (image, letter, frame) => `<div class="avatar-frame frame-${frame}">${image ? `<img src="${esc(image)}" alt="">` : `<span>${esc(letter)}</span>`}</div>`;
  const initial = name => (String(name).trim().charAt(0) || '?').toUpperCase();
  function linkButton(item) {
    const link = parseLink(item.u); if (!link) return '';
    const label = item.t || link.site || link.plain, hint = link.url ? link.url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '') : link.plain;
    return `<button class="link-card" ${link.url ? `data-link="${esc(link.url)}"` : `data-copy="${esc(link.plain)}"`} title="${esc(hint)}"><i class="link-dot" data-color="${esc(link.color)}">${esc(initial(link.site || label))}</i><span><b>${esc(label)}</b><small>${esc(hint)}</small></span></button>`;
  }
  async function render() {
    if (q('#profile').hidden) return;
    const friend = friendNow(), me = !friend;
    const data = me ? { ...own(), ...(draft || {}) } : { ...DEFAULTS, ...(friend.card || {}) };
    const name = me ? myName(data) : friend.nick;
    const { skin, slim } = me ? myLook() : friendLook({ card: data, nick: name });
    const avatar = (me ? state.avatar : data.avatar) || await window.osySkin.face(skin).catch(() => '');
    q('#profile').style.setProperty('--pacc', data.accent || 'var(--acc)');
    q('#profAvatar').innerHTML = frameBox(avatar, initial(name), data.frame);
    q('#profName').textContent = name;
    q('#profStatus').textContent = data.status || ''; q('#profStatus').hidden = !data.status;
    const playing = me ? state.playing : friend.playing;
    q('#profOnline').textContent = window.osyT(me ? (playing ? 'Играет' : 'Это вы') : friend.kind !== 'friend' ? 'Ещё не в друзьях' : playing ? 'Играет' : friend.online ? 'В сети' : 'Не в сети') + (playing && !me && friend.gameProfile ? `: ${friend.gameProfile}` : '');
    q('#profOnline').classList.toggle('on', !!(me ? playing : friend.online));
    const code = me ? window.osySocial?.profile?.friend_code : friend.code;
    q('#profCode').hidden = !code; q('#profCode').textContent = code || '';
    q('#profCountry').textContent = data.country || ''; q('#profCountry').hidden = !data.country;
    q('#profBio').textContent = data.bio || (me ? window.osyT('Расскажите о себе: нажмите «Оформить профиль».') : window.osyT('Друг пока ничего о себе не написал.'));
    q('#profBio').classList.toggle('muted', !data.bio);
    q('#profLinks').innerHTML = cleanLinks(data.links).map(linkButton).join('') || (me ? `<button class="text-btn" data-edit-links>${window.osyT('Добавить ссылку на соцсеть')}</button>` : '');
    document.querySelectorAll('#profLinks .link-dot').forEach(dot => { if (dot.dataset.color) dot.style.backgroundColor = dot.dataset.color; });
    q('#profEdit').hidden = !me || !!draft; q('#profAvatarBtn').hidden = !me;
    q('#profChat').hidden = me || friend.kind !== 'friend'; q('#profJoin').hidden = me || !friend.worldAvailable; q('#profBack').hidden = me;
    const image = data.banner === 'image' ? (me ? state.banner : data.bannerImg) : '';
    q('#bannerCover').style.backgroundImage = image ? `url("${image}")` : 'none';
    bannerScene ||= window.osyScene.createScene(q('#bannerScene'), q('#banner'), q('#bannerGround'), healed => { bannerFolk?.place(healed); bannerYard?.place(healed); });
    const biome = data.banner.startsWith('biome:') && window.osyScene.BIOMES[data.banner.slice(6)] ? data.banner.slice(6) : 'plains';
    bannerScene.show({ id: `profile-${name}`, biome, base: theme.bgColor, cover: image ? 'image' : '', flat: true });
    bannerFolk ||= window.osyFolk.create(q('#bannerFolk'), bannerScene, { hobby: null, at: .36, spot: what => bannerYard?.spot(what), onMenu: () => {} });
    bannerYard ||= window.osyYard.create(q('#banner'), bannerScene, { live: false, alive: true, treeAt: .64, before: q('#bannerFolk'), folk: () => bannerFolk });
    bannerYard.show(me ? window.osyYardSummary?.() : data.yard);
    bannerFolk.set([{ id: '', me: true, name, label: name, skin, slim }]);
    const hours = me ? state.profiles.reduce((sum, p) => sum + (p.playSeconds || 0), 0) : data.hours, week = me ? myWeek() : data.week;
    const top = me ? builds().slice(0, 5).map(p => ({ n: p.name, s: p.playSeconds, b: window.osyScene.biomeOf(p) })) : data.top || [];
    const hidden = me ? draft && !draft.showHours : hours === null || hours === undefined;
    q('#profHoursBlock').hidden = !!hidden;
    if (!hidden) {
      q('#profHours').textContent = playtimeLabel(hours) || `0 ${window.osyT('мин')}`;
      const best = Math.max(3600, ...(week || [0]));
      q('#profWeek').innerHTML = (week || []).map((seconds, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const label = d.toLocaleDateString(window.osyLocale(), { weekday: 'short' }); return `<div class="day" title="${esc(playtimeLabel(seconds) || window.osyT('не играл'))}"><b>${seconds >= 60 ? esc(shortTime(seconds)) : ''}</b><i data-h="${seconds / best}"></i><span>${esc(label)}</span></div>`; }).join('');
      document.querySelectorAll('#profWeek i').forEach(bar => { bar.style.height = `${Math.max(3, Number(bar.dataset.h) * 92)}px`; bar.classList.toggle('none', Number(bar.dataset.h) === 0); });
      const showBuilds = me ? (draft || own()).showBuilds : true;
      q('#profBuilds').innerHTML = showBuilds ? top.map(t => `<div class="playtime"><span class="slot"><img src="${window.osyScene.blockIcon(t.b)}" alt=""></span><span>${esc(t.n)}</span><b>${esc(playtimeLabel(t.s))}</b></div>`).join('') : '';
    }
    renderExtras(me, data);
  }
  const plate = (icon, frame) => `<span class="ach-plate ${esc(frame)}">${icon ? `<img src="${esc(icon)}" alt="">` : window.osyPixels.html('trophy')}</span>`;
  const big = n => Number(n || 0).toLocaleString(window.osyLocale());
  const distance = m => m >= 1000 ? `${(m / 1000).toLocaleString(window.osyLocale(), { maximumFractionDigits: m >= 100000 ? 0 : 1 })} ${window.osyT('км')}` : `${big(m)} ${window.osyT('м')}`;
  function renderExtras(me, data) {
    const settings = me ? { ...own(), ...(draft || {}) } : null;
    const ach = me ? myAch() : data.ach, stats = me ? myStats() : data.stats, badges = me ? myBadges() : data.badges || [];
    const achHidden = me ? !settings.showAch && !!draft : !ach;
    q('#profAchBlock').hidden = achHidden;
    if (!achHidden) {
      q('#profAchCount').textContent = ach ? big(ach.n) : '0';
      q('#profAchOf').textContent = ach?.of ? window.osyT('из {{count}} во всех сборках', { count: big(ach.of) }) : window.osyT('получено');
      q('#profAchShelf').innerHTML = (ach?.s || []).map(a => `<div class="ach-show ${esc(a.f)}${a.p ? ' pinned' : ''}" title="${esc(a.d)}">${plate(a.i, a.f)}<span><b>${esc(a.t)}</b><small>${esc(a.d)}</small></span></div>`).join('')
        || `<p class="muted">${esc(window.osyT(me ? 'Пока пусто. Сыграйте в любую сборку от 1.12 — достижения появятся здесь сами. Отметьте звёздочкой до трёх любимых, и они встанут на витрину.' : 'Друг пока не получил достижений.'))}</p>`;
      q('#profAchAll').hidden = !me;
    }
    const statsHidden = me ? (!settings.showStats && !!draft) || !stats : !stats;
    q('#profStatsBlock').hidden = statsHidden;
    if (!statsHidden) q('#profStats').innerHTML = STATS.map(([k, icon, label]) => `<div class="stat">${window.osyPixels.html(icon)}<b>${esc(k === 'm' ? distance(stats[k]) : big(stats[k]))}</b><small>${esc(window.osyT(label))}</small></div>`).join('');
    const shown = me ? BADGES : BADGES.filter(([id]) => badges.includes(id));
    q('#profBadgesBlock').hidden = !shown.length;
    q('#profBadges').innerHTML = shown.map(([id, icon, title, goal]) => `<div class="badge${badges.includes(id) ? ' got' : ''}" title="${esc(window.osyT(goal))}">${window.osyPixels.html(icon)}<b>${esc(window.osyT(title))}</b><small>${esc(window.osyT(goal))}</small></div>`).join('');
  }
  q('#profAchAll').onclick = () => {
    const per = Object.entries(summary()?.per || {}).sort((a, b) => b[1].done - a[1].done);
    const id = per[0]?.[0] || state.sel || state.profiles[0]?.id;
    if (id) openAchievements(id);
  };
  const shortTime = seconds => seconds >= 3600 ? `${Math.round(seconds / 360) / 10} ${window.osyT('ч')}` : `${Math.round(seconds / 60)} ${window.osyT('мин')}`;
  function open(friend = null) { view = friend; closeEditor(); openTab('profile'); }

  const fields = { name: '#edName', status: '#edStatus', bio: '#edBio', country: '#edCountry' };
  function drawEditor() {
    q('#edBanners').innerHTML = Object.entries(window.osyScene.BIOMES).map(([key, b]) => `<button class="biome${draft.banner === `biome:${key}` ? ' on' : ''}" data-banner="biome:${key}" title="${window.osyT(b.name)}" aria-label="${window.osyT(b.name)}"><img src="${window.osyScene.blockIcon(key)}" alt=""></button>`).join('') + `<button class="biome own-banner${draft.banner === 'image' ? ' on' : ''}" data-banner="image">${window.osyT('Своя картинка')}</button>`;
    const face = state.avatar || '';
    q('#edFrames').innerHTML = Object.entries(FRAMES).map(([key, name]) => `<button class="frame-pick${draft.frame === key ? ' on' : ''}" data-frame="${key}" title="${window.osyT(name)}" aria-label="${window.osyT(name)}">${frameBox(face, initial(myName(draft)), key)}</button>`).join('');
    q('#edLinks').innerHTML = draft.links.map((item, i) => `<div class="link-row" data-i="${i}"><input data-link-field="u" maxlength="200" placeholder="youtube.com/@channel" value="${esc(item.u)}" aria-label="${window.osyT('Ссылка или ник')}"><input data-link-field="t" maxlength="32" placeholder="${window.osyT('Подпись')}" value="${esc(item.t)}" aria-label="${window.osyT('Подпись')}"><button class="square" data-link-remove title="${window.osyT('Удалить')}" aria-label="${window.osyT('Удалить')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10"/></svg></button></div>`).join('');
    q('#edAddLink').disabled = draft.links.length >= 8;
  }
  function openEditor(focus) {
    draft = own();
    draft.name = myName(draft).slice(0, 24);
    for (const [key, field] of Object.entries(fields)) q(field).value = draft[key] || '';
    q('#edAccentOn').checked = !!draft.accent; q('#edAccent').value = draft.accent || '#86b84f'; q('#edAccent').disabled = !draft.accent;
    q('#edHours').checked = draft.showHours; q('#edBuilds').checked = draft.showBuilds; q('#edAch').checked = draft.showAch; q('#edStats').checked = draft.showStats;
    drawEditor();
    q('#profileEditor').hidden = false; q('#profile').classList.add('editing');
    render();
    if (focus === 'links') { if (!draft.links.length) addLink(); q('#edLinks').scrollIntoView({ block: 'center' }); q('#edLinks input')?.focus(); }
  }
  function closeEditor() { draft = null; q('#profileEditor').hidden = true; q('#profile').classList.remove('editing'); }
  function addLink() { draft.links.push({ t: '', u: '' }); drawEditor(); q('#edLinks .link-row:last-child input')?.focus(); }
  async function saveEditor() {
    const name = text(draft.name, 24);
    if (name.length < 2) { say(window.osyT('В имени должно быть от 2 до 24 знаков')); q('#edName').focus(); return; }
    const bad = draft.links.filter(item => item.u.trim() && !parseLink(item.u));
    if (bad.length) { say(window.osyT('Проверьте ссылку: {{link}}', { link: bad[0].u })); return; }
    try {
      const next = await call('config:set', { socialUsername: name });
      const data = { ...draft, name, status: text(draft.status, 64), bio: text(draft.bio, 256), country: text(draft.country, 32), links: cleanLinks(draft.links) };
      localStorage.setItem(KEY, JSON.stringify(data));
      closeEditor(); apply(next);
      window.osySocial?.updateProfile?.(name);
      render(); publish(); sfx.ok(); say(window.osyT('Профиль сохранён'));
    } catch {}
  }
  for (const [key, field] of Object.entries(fields)) q(field).oninput = e => { if (draft) { draft[key] = e.target.value; render(); } };
  q('#edAccentOn').onchange = e => { q('#edAccent').disabled = !e.target.checked; draft.accent = e.target.checked ? q('#edAccent').value : ''; render(); };
  q('#edAccent').oninput = e => { draft.accent = e.target.value; render(); };
  q('#edHours').onchange = e => { draft.showHours = e.target.checked; render(); };
  q('#edBuilds').onchange = e => { draft.showBuilds = e.target.checked; render(); };
  q('#edAch').onchange = e => { draft.showAch = e.target.checked; render(); };
  q('#edStats').onchange = e => { draft.showStats = e.target.checked; render(); };
  q('#edBanners').onclick = async e => {
    const banner = e.target.closest('[data-banner]')?.dataset.banner; if (!banner) return;
    if (banner === 'image') {
      try { const next = await call('banner:pick'); if (next) apply(next); else if (!state.banner) return; } catch { return; }
    }
    draft.banner = banner; drawEditor(); render();
  };
  q('#edFrames').onclick = e => { const frame = e.target.closest('[data-frame]')?.dataset.frame; if (frame) { draft.frame = frame; drawEditor(); render(); } };
  q('#edAddLink').onclick = addLink;
  q('#edLinks').oninput = e => { const row = e.target.closest('[data-i]'); if (row) { draft.links[row.dataset.i][e.target.dataset.linkField] = e.target.value; render(); } };
  q('#edLinks').onclick = e => { if (!e.target.closest('[data-link-remove]')) return; draft.links.splice(e.target.closest('[data-i]').dataset.i, 1); drawEditor(); render(); };
  q('#edAvatar').onclick = async () => { try { apply(await call('avatar:pick')); drawEditor(); render(); } catch {} };
  q('#edAvatarClear').onclick = async () => { try { apply(await call('avatar:clear')); drawEditor(); render(); } catch {} };
  q('#edSave').onclick = saveEditor;
  q('#edCancel').onclick = () => { closeEditor(); render(); };
  q('#profEdit').onclick = () => openEditor();
  q('#profBack').onclick = () => openTab('friends');
  q('#profChat').onclick = () => openChat(view.id);
  q('#profJoin').onclick = () => joinFriend(view.id);
  q('#profAvatarBtn').onclick = () => openTab('skin');
  q('#profCode').onclick = () => copyText(q('#profCode').textContent, window.osyT('Код друга скопирован'));
  q('#profLinks').onclick = async e => {
    if (e.target.closest('[data-edit-links]')) return openEditor('links');
    const copy = e.target.closest('[data-copy]')?.dataset.copy; if (copy) return copyText(copy, window.osyT('Скопировано'));
    const link = e.target.closest('[data-link]')?.dataset.link; if (!link) return;
    if (view && !await askUser({ title: 'Открыть ссылку в браузере?', text: link, ok: 'Открыть' })) return;
    call('open', link).catch(() => {});
  };

  let crowd = null;
  function folk() {
    const host = q('#sceneFolk'); if (!host || !state.s) return;
    crowd ||= window.osyFolk.create(host, scene, { onMenu: folkMenu, onToss: sendToss, onHit: sendSnowHit, spot: name => window.osyYardSpot?.(name) });
    const friends = socialItems.filter(f => f.kind === 'friend' && f.online).slice(0, 5), name = state.account?.name || '';
    crowd.set([{ id: '', name, label: name || window.osyT('Ваш профиль'), ...myLook(), me: true }, ...friends.map(f => ({ id: f.id, name: f.nick, label: f.worldAvailable ? window.osyT('{{name}}: мир открыт', { name: f.nick }) : f.nick, ...friendLook(f), join: f.worldAvailable }))]);
    shareSkins();
    const look = JSON.stringify(myLook()); if (look.length < 60000 && look !== localStorage.getItem('osy-splash-look')) localStorage.setItem('osy-splash-look', look);
  }
  const place = healed => crowd?.place(healed);
  window.osyFolkBoxes = () => crowd && !window.osyGame?.current() ? crowd.boxes() : [];
  window.osyFolkHit = (x, y, vx, vy, r) => {
    const hit = !!crowd?.hit(x, y, vx, vy, r);
    if (hit) localStorage.setItem('osy-snow-hits', String(snowHits() + 1));
    return hit;
  };
  let tossed = [];
  function sendToss(id, msg) {
    const friends = socialItems.filter(f => f.kind === 'friend' && f.online && (!id || f.id === id)).slice(0, 5), now = Date.now();
    if (!friends.length || !window.osySocial?.connected) return true;
    tossed = tossed.filter(at => now - at < 10000);
    if (tossed.length + friends.length > (msg.v ? 8 : 6)) return false;
    for (const f of friends) { tossed.push(now); window.osySocial.signal(f.id, 'toss', { w: id ? 'you' : 'me', ...msg }); }
    return true;
  }
  const signalled = [];
  function friendSignal(id, type, data) {
    const friend = socialItems.find(f => f.id === id && f.kind === 'friend' && f.online), now = Date.now();
    while (signalled.length && now - signalled[0] > 10000) signalled.shift();
    if (!friend || !window.osySocial?.connected || signalled.length >= 6) return false;
    signalled.push(now); window.osySocial.signal(id, type, data); return true;
  }
  function sendSnowHit(id, vx, vy, r) { if (id) friendSignal(id, 'snowhit', { vx: Math.round(vx * 10) / 10, vy: Math.round(vy * 10) / 10, r: Math.round(r * 10) / 10 }); }
  const heardFrom = {};
  window.addEventListener('osy-social', event => {
    const { type, id, data } = event.detail || {};
    if ((type !== 'wave' && type !== 'snowhit') || !crowd) return;
    const now = Date.now(), recent = heardFrom[id] = (heardFrom[id] || []).filter(at => now - at < 10000), friend = socialItems.find(f => f.id === id && f.kind === 'friend');
    if (!friend || recent.push(now) > 8) return;
    if (type === 'wave') { crowd.wave(id, window.osyT('{{name}} машет вам', { name: friend.nick })); crowd.wave(''); }
    else crowd.struck('', data, window.osyT('{{name}} попал в вас снежком', { name: friend.nick }));
  });
  const gotToss = {};
  window.addEventListener('osy-social', event => {
    const { type, id, data } = event.detail || {};
    if (type !== 'toss' || !data || !crowd) return;
    const now = Date.now(), recent = gotToss[id] = (gotToss[id] || []).filter(at => now - at < 10000), friend = socialItems.find(f => f.id === id && f.kind === 'friend');
    if (!friend || recent.push(now) > 16) return;
    crowd.toss(data.w === 'you' ? '' : id, data, data.w === 'you' ? window.osyT('{{name}} вас швыряет', { name: friend.nick }) : '');
  });
  let sharedSkins = '';
  function shareSkins() {
    if (!socialItems.length && !sharedSkins) return;
    const list = socialItems.filter(f => f.kind === 'friend' && f.card?.skin && f.card.mc).map(f => ({ name: f.card.mc, skin: f.card.skin, slim: !!f.card.slim }));
    const key = JSON.stringify(list.map(f => [f.name, f.slim, f.skin.length, f.skin.slice(-60)]));
    if (key === sharedSkins) return;
    sharedSkins = key;
    Promise.all(list.map(async f => ({ ...f, cape: await capeUrl(f.skin) }))).then(ready => window.osy.invoke('skins:friends', ready)).catch(() => { sharedSkins = ''; });
  }
  const menu = q('#folkMenu');
  let menuFor = '';
  function folkMenu(id, x, y) {
    const friend = socialItems.find(f => f.id === id);
    menuFor = id;
    menu.innerHTML = `<button class="menu-item" role="menuitem" data-folk="profile">${window.osyT('Посмотреть профиль')}</button>` + (friend?.online ? `<button class="menu-item" role="menuitem" data-folk="wave">${window.osyT('Помахать')}</button>` : '') + (!id ? `<button class="menu-item" role="menuitem" data-folk="dance">${window.osyT('Потанцевать')}</button>` : '') + (friend?.worldAvailable ? `<button class="menu-item" role="menuitem" data-folk="join">${window.osyT('Зайти в мир')}</button>` : '');
    menu.hidden = false;
    const box = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - box.width - 8))}px`; menu.style.top = `${Math.max(8, Math.min(y, innerHeight - box.height - 8))}px`;
    menu.firstChild.focus({ preventScroll: true });
  }
  menu.onclick = e => {
    const action = e.target.closest('[data-folk]')?.dataset.folk; if (!action) return;
    menu.hidden = true;
    const friend = socialItems.find(f => f.id === menuFor);
    if (action === 'wave') { crowd?.wave(''); if (friend && !friendSignal(friend.id, 'wave', {})) toast(window.osyT('Друг сейчас не в сети')); return; }
    if (action === 'dance') return crowd?.dance('');
    if (action === 'join') { if (friend) joinFriend(friend.id); } else if (friend || !menuFor) open(friend || null);
  };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#folkMenu')) menu.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menu.hidden = true; });
  window.addEventListener('blur', () => { menu.hidden = true; });

  let skinScene = null, shown = null, twin = null;
  function model(url, slim) { shown = { url, slim }; if (!window.osySkinFigure) fit(); double(); }
  function double() {
    if (!shown || !skinScene) return;
    twin ||= window.osyFolk.create(q('#skinFolk'), skinScene, { roam: false, plain: true, hobby: null, at: .84, onMenu: () => {} });
    twin.set([{ id: '', me: true, name: '', label: '', skin: shown.url, slim: shown.slim }]);
  }
  function stage() {
    skinScene ||= window.osyScene.createScene(q('#skinScene'), q('#skinBack'), q('#skinFloor'), healed => { fit(); twin?.place(healed); });
    skinScene.show({ id: 'wardrobe-3', biome: 'plains', base: theme.bgColor, cover: '', floor: .68 });
    double();
  }
  function fit() {
    const host = q('#skin3d'), w = host.clientWidth, h = host.clientHeight;
    const figure = window.osySkinFigure;
    if (!(shown || figure) || !skinScene || w < 40 || h < 40) return;
    const floor = skinScene.groundAt(w / 2) || h * .8, size = Math.max(2, Math.min(22, Math.floor(Math.min((floor - 14) / 32, w / 21))));
    if (figure) { figure.fit(size, Math.round(floor)); return; }
    window.osySkin.mount(q('#skinModel'), shown.url, { slim: shown.slim, size });
    q('#skinModel').style.paddingTop = `${Math.round(floor - 32 * size)}px`;
  }
  const READY = ['Ольха', 'Кварц', 'Бруно', 'Мята', 'Искра', 'Лютик', 'Граб', 'Сойка', 'Ежевика', 'Янтарь', 'Ветер', 'Пион', 'Рысь', 'Осока', 'Кедр', 'Лада'];
  const wardrobe = () => window.osyLook?.draw();
  const capeUrl = async skin => (await window.osyOutfit.capeOf(skin).catch(() => null))?.toDataURL('image/png') || '';

  const pings = {};
  function servers() {
    const list = state.servers || [];
    q('#serverList').innerHTML = list.map(s => {
      const r = pings[s.id];
      const info = !r ? window.osyT('Проверяю…') : r.online ? window.osyT('{{count}} из {{max}} играют', { count: r.players, max: r.max }) : window.osyT('Не отвечает');
      return `<div class="server${r?.online ? ' up' : ''}"><button class="server-main" data-server="${esc(s.id)}" title="${esc([r?.motd || s.address, r?.version].filter(Boolean).join('\n'))}"><span class="slot">${r?.icon ? `<img src="${esc(r.icon)}" alt="">` : window.osyPixels.html('compass')}</span><span><b translate="no">${esc(s.name)}</b><small>${esc(info)}</small></span></button><button class="server-x" data-server-edit="${esc(s.id)}" title="${window.osyT('Изменить')}" aria-label="${window.osyT('Изменить')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 9l.6-2.4L7 1.2 8.8 3 3.4 8.4z"/></svg></button><button class="server-x" data-server-remove="${esc(s.id)}" title="${window.osyT('Удалить')}" aria-label="${window.osyT('Удалить')}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10"/></svg></button></div>`;
    }).join('');
  }
  let pinging = 0;
  async function pingServers(force) {
    if (!force && Date.now() - pinging < 45000 && (state.servers || []).every(s => s.id in pings)) return;
    for (const s of state.servers || []) if (!(s.id in pings)) pings[s.id] = null;
    pinging = Date.now();
    await Promise.all((state.servers || []).map(async s => { pings[s.id] = await window.osy.invoke('servers:ping', s.id).catch(() => ({ online: false })); servers(); }));
  }
  let editing = '';
  function openServer(id = '') {
    const s = (state.servers || []).find(x => x.id === id); editing = s ? id : '';
    q('#serverDlgTitle').textContent = window.osyT(s ? 'Изменить сервер' : 'Новый сервер'); q('#serverSave').textContent = window.osyT(s ? 'Сохранить' : 'Добавить');
    q('#serverAddress').value = s?.address || ''; q('#serverName').value = s?.name || ''; q('#serverError').hidden = true; q('#serverDlg').showModal(); q('#serverAddress').focus();
  }
  q('#serverAdd').onclick = () => openServer(); q('#serverCancel').onclick = () => q('#serverDlg').close();
  q('#serverSave').onclick = async () => {
    const input = { address: q('#serverAddress').value, name: q('#serverName').value };
    try { apply(await window.osy.invoke(editing ? 'servers:edit' : 'servers:add', { ...input, id: editing })); if (editing) delete pings[editing]; q('#serverDlg').close(); pingServers(true); sfx.ok(); }
    catch (error) { sfx.err(); q('#serverError').textContent = window.osyTranslateRuntime(String(error.message || error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '')); q('#serverError').hidden = false; }
  };
  for (const id of ['#serverAddress', '#serverName']) q(id).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q('#serverSave').click(); } };
  q('#serverList').onclick = async e => {
    const remove = e.target.closest('[data-server-remove]')?.dataset.serverRemove, id = e.target.closest('[data-server]')?.dataset.server;
    const edit = e.target.closest('[data-server-edit]')?.dataset.serverEdit; if (edit) return openServer(edit);
    if (remove) { if (await askDelete(window.osyT('Убрать сервер из списка?'))) try { apply(await call('servers:remove', remove)); } catch {} return; }
    const server = (state.servers || []).find(s => s.id === id), p = state.profiles.find(x => x.id === state.sel);
    if (!server) return;
    if (!p) return toast('Сначала создайте сборку', [window.osyT('Новая сборка'), () => q('#new').click()]);
    if (isRunning(p.id)) return toast('Эта сборка уже запущена. Закройте игру или выберите другую сборку.');
    const text = window.osyT('Запустить сборку «{{name}}» и подключиться к {{address}}?', { name: p.name, address: server.address }), sure = askUser({ title: server.name, own: true, text, ok: 'Играть' });
    window.osy.invoke('servers:ping', { id: server.id, pid: p.id }).then(r => {
      if (!q('#askDlg').open || q('#askText').textContent !== text) return;
      const more = !r?.online ? window.osyT('Сервер сейчас не отвечает.') : r.fits === false ? window.osyT('Сервер работает на версии {{version}}, а в сборке Minecraft {{mc}}: он может не пустить.', { version: r.version || '?', mc: p.mc }) : ''; if (more) q('#askText').textContent = `${text} ${more}`;
    }).catch(() => {});
    if (await sure) launchFromButton(p.id, server.address);
  };
  const pingSeen = () => { if (!document.hidden && !q('#play').hidden) pingServers(); };
  setInterval(pingSeen, 60000); document.addEventListener('visibilitychange', pingSeen);

  function update() { folk(); servers(); pingServers(); render(); wardrobe(); prepareCard().catch(() => {}); publish(); }
  window.osyPlayer = { publish, crowd: () => crowd, look: myLook, friendLook, real: () => ({ skin: mySkin(), slim: state.skinVariant === 'slim' }), ready: () => READY.map(name => window.osySkin.starter(name)), own, open, render, folk, place, update, wardrobe, model, stage, closeEditor, friend: () => view, reset: () => { view = null; } };
})();
