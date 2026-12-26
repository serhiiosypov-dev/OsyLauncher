(() => {
const tauri = window.__TAURI_INTERNALS__, call = (channel, arg) => tauri.invoke('call', { channel, arg: arg ?? null }), find = q => document.querySelector(q);
const WORDS = {
  ru: { new: ['Установить лаунчер', 'Лаунчер встанет за минуту. Сам Minecraft скачается при первом запуске.', 'Установить'], up: ['Обновить лаунчер', 'Миры, сборки, скины и настройки останутся на месте.', 'Обновить'], pick: 'Изменить', desk: 'Ярлык на рабочем столе', terms: 'Нажимая кнопку, вы принимаете <u>условия</u>',
    work: ['Устанавливаю', 'Обычно это занимает меньше минуты.', 'Java отдельно ставить не нужно: лаунчер сам скачает нужную для каждой версии Minecraft.'], done: ['Всё готово', 'Лаунчер установлен. Создайте сборку и заходите в мир.', 'Играть'], tg: 'Новости и связь', close: 'Закрыть',
    wipe: ['Удалить лаунчер?', 'Вместе с лаунчером удалятся все миры, сборки, моды, скриншоты, скины и профиль. Вернуть их будет нельзя.', 'Удалить'], keep: ['Удалить лаунчер?', 'Лаунчер удалится, а миры, сборки и настройки останутся для следующей установки.', 'Удалить'], data: 'Удалить миры и все данные', no: 'Отмена',
    clean: ['Удаляю', 'Убираю файлы лаунчера.', ''], gone: ['Лаунчер удалён', 'Миры, сборки и настройки тоже удалены. Следующая установка начнётся с чистого листа.', 'Закрыть'], kept: ['Лаунчер удалён', 'Миры и настройки остались на компьютере.', 'Закрыть'] },
  uk: { new: ['Встановити лаунчер', 'Лаунчер встановиться за хвилину. Сам Minecraft завантажиться під час першого запуску.', 'Встановити'], up: ['Оновити лаунчер', 'Світи, збірки, скіни й налаштування залишаться на місці.', 'Оновити'], pick: 'Змінити', desk: 'Ярлик на робочому столі', terms: 'Натискаючи кнопку, ви приймаєте <u>умови</u>',
    work: ['Встановлюю', 'Зазвичай це займає менше хвилини.', 'Java окремо встановлювати не потрібно: лаунчер сам завантажить потрібну для кожної версії Minecraft.'], done: ['Усе готово', 'Лаунчер встановлено. Створіть збірку й заходьте у світ.', 'Грати'], tg: 'Новини та зв’язок', close: 'Закрити',
    wipe: ['Видалити лаунчер?', 'Разом із лаунчером видаляться всі світи, збірки, моди, скриншоти, скіни й профіль. Повернути їх буде неможливо.', 'Видалити'], keep: ['Видалити лаунчер?', 'Лаунчер видалиться, а світи, збірки й налаштування залишаться для наступного встановлення.', 'Видалити'], data: 'Видалити світи й усі дані', no: 'Скасувати',
    clean: ['Видаляю', 'Прибираю файли лаунчера.', ''], gone: ['Лаунчер видалено', 'Світи, збірки й налаштування теж видалено. Наступне встановлення почнеться з чистого аркуша.', 'Закрити'], kept: ['Лаунчер видалено', 'Світи й налаштування залишилися на комп’ютері.', 'Закрити'] },
  en: { new: ['Install the launcher', 'It takes about a minute. Minecraft itself downloads on first launch.', 'Install'], up: ['Update the launcher', 'Your worlds, builds, skins and settings stay in place.', 'Update'], pick: 'Change', desk: 'Desktop shortcut', terms: 'By continuing you accept the <u>terms</u>',
    work: ['Installing', 'This usually takes less than a minute.', 'No need to install Java: the launcher downloads the right one for every Minecraft version.'], done: ['All set', 'The launcher is installed. Create a build and jump in.', 'Play'], tg: 'News and feedback', close: 'Close',
    wipe: ['Remove the launcher?', 'All worlds, builds, mods, screenshots, skins and your profile will be deleted too. This cannot be undone.', 'Remove'], keep: ['Remove the launcher?', 'The launcher will be removed. Your worlds, builds and settings will stay for the next install.', 'Remove'], data: 'Delete worlds and all data', no: 'Cancel',
    clean: ['Removing', 'Cleaning up launcher files.', ''], gone: ['Launcher removed', 'Worlds, builds and settings are deleted too. The next install starts fresh.', 'Close'], kept: ['Launcher removed', 'Your worlds and settings are still on this computer.', 'Close'] },
};
const FAILED = { ru: 'Попробовать ещё', uk: 'Спробувати ще', en: 'Try again' };
const icon = name => `<img class="px" src="${window.osySetupIcons[name]}" alt="">`;
let info = null, lang = 'ru', page = '', desk = true, change = null, folder = '';

const press = (id, work) => { const e = find(id); if (e) e.onclick = work; };
function draw(next) {
  page = next; document.documentElement.lang = lang;
  const w = WORDS[lang], [title, about, act] = w[page], start = page === 'new' || page === 'up', out = [`<h1>${title}</h1><p class="about">${about}</p>`];
  const go = kind => out.push(`<button id="go" class="play ${kind}">${act}</button>`), row = text => out.push(`<label class="row"><input id="desk" type="checkbox"${desk ? ' checked' : ''}><span>${text}</span></label>`);
  if (start) {
    go('down'); out.push(`<div class="field">${icon('folder')}<span id="folder"></span></div><button id="pick" class="ghost">${w.pick}</button>`); row(w.desk);
    out.push(`<div class="terms">${w.terms}</div><div id="langs" class="switch box">${[['uk', 'Українська'], ['ru', 'Русский'], ['en', 'English']].map(([id, name]) => `<button data-lang="${id}"${id === lang ? ' class="on"' : ''}>${name}</button>`).join('')}</div>`);
  } else if (page === 'work' || page === 'clean') out.push(`<div class="bar"><i id="bar"></i></div><p class="tip" id="tip">${act}</p>`);
  else if (page === 'done') { go(''); out.push(`<button id="tg" class="ghost">${icon('heads')}${w.tg}</button><button id="close" class="ghost">${w.close}</button>`); }
  else if (page === 'wipe' || page === 'keep') { go('red plain'); out.push(`<button id="close" class="ghost">${w.no}</button>`); row(w.data); }
  else go('plain');
  find('#page').innerHTML = out.join('');
  if (start) {
    find('#folder').textContent = '\u200e' + folder;
    press('#pick', async () => { const got = await call('setup:pick', { dir: folder, title: { ru: 'Папка для лаунчера', uk: 'Тека для лаунчера', en: 'Launcher folder' }[lang] }); if (got) { folder = got.dir; draw(got.update ? 'up' : 'new'); } });
    find('#desk').onchange = e => { desk = e.target.checked; }; press('.terms u', () => call('setup:terms', lang));
    for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { lang = b.dataset.lang; draw(page); };
    press('#go', () => run('work', 'setup:install', { dir: folder, desktop: desk, lang }, 'done'));
  } else if (page === 'done') { press('#go', () => call('setup:close', { run: true })); press('#close', () => call('setup:close', {})); press('#tg', () => call('setup:news')); }
  else if (page === 'wipe' || page === 'keep') { find('#desk').onchange = e => { desk = e.target.checked; draw(desk ? 'wipe' : 'keep'); }; press('#close', () => call('setup:close', {})); press('#go', () => run('clean', 'setup:remove', { wipe: desk }, desk ? 'gone' : 'kept')); }
  else if (page === 'gone' || page === 'kept') press('#go', () => call('setup:close', {}));
}
async function run(screen, channel, arg, next) {
  draw(screen); if (screen === 'work') change?.('work');
  const began = performance.now(), LEAST = screen === 'work' ? 3600 : 1800; let ready = false, stop = false;
  const tick = now => { const bar = find('#bar'); if (!bar || stop) return; const k = Math.min(1, (now - began) / LEAST); bar.style.width = `${Math.round((ready ? k : Math.min(.9, k)) * 27) / 27 * 100}%`; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  try { await call(channel, arg); ready = true; } catch (error) {
    stop = true; find('#tip').textContent = String(error); find('#tip').classList.add('bad');
    const again = document.createElement('button'); again.id = 'close'; again.className = 'ghost'; again.style.top = '284px'; again.textContent = FAILED[lang]; again.onclick = () => run(screen, channel, arg, next); find('#page').append(again); return;
  }
  await new Promise(resolve => setTimeout(resolve, Math.max(250, LEAST - (performance.now() - began)))); draw(next); if (next === 'done') change?.('done');
}
(async () => {
  info = await call('setup:info'); lang = info.lang; folder = info.dir; find('#version').textContent = info.version; window.osySetupHour = info.remove ? 4 : 18;
  draw(info.remove ? 'wipe' : info.update ? 'up' : 'new'); window.osySetupReady = true;
  change = await window.osySetupScene.show(find('#scene'), info.remove ? 'remove' : 'start');
})();
window.addEventListener('contextmenu', event => event.preventDefault());
})();