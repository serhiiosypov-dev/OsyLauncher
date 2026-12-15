// Новости о лаунчере для колокольчика: файл news.json в репозитории на GitHub.
// Нет сети — берём копию, которая пришла с установкой. Ссылки пропускаем только на свои страницы.
const { ipcMain, app } = require('electron');
const fs = require('fs');
const path = require('path');

const NEWS_URL = 'https://raw.githubusercontent.com/serhiiosypov-dev/OsyLauncher/main/news.json';
const HOSTS = new Set(['t.me', 'github.com']);

const text = (value, max) => {
  const pick = v => typeof v === 'string' ? v.trim().slice(0, max) : '';
  if (typeof value === 'string') return { ru: pick(value), uk: pick(value), en: pick(value) };
  const ru = pick(value?.ru), en = pick(value?.en), uk = pick(value?.uk);
  return { ru: ru || en, uk: uk || ru || en, en: en || ru };
};
const safeUrl = value => {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && HOSTS.has(url.hostname) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
};
function clean(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.news) ? data.news : [];
  return list
    .filter(n => n && typeof n.id === 'string' && /^[\w.-]{1,80}$/.test(n.id))
    .slice(0, 30)
    .map(n => ({ id: n.id, date: /^\d{4}-\d{2}-\d{2}$/.test(n.date) ? n.date : '', title: text(n.title, 140), text: text(n.text, 900), url: safeUrl(n.url) }))
    .filter(n => n.title.ru);
}
function bundled() {
  try { return clean(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'news.json'), 'utf8'))); } catch { return []; }
}

ipcMain.handle('news:list', async () => {
  try {
    const r = await fetch(NEWS_URL, { headers: { 'User-Agent': 'OsyLauncher' }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(String(r.status));
    const list = clean(await r.json());
    if (list.length) return { list, live: true };
  } catch {}
  return { list: bundled(), live: false };
});

module.exports = { clean };
