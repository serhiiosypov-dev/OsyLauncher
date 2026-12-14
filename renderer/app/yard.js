// Двор на главной: связывает yard.js с пейзажем, человечками, настройками и профилем.
const yard = window.osyYard.create($('#world'), scene, {
  before: $('#sceneFolk'),
  folk: () => window.osyPlayer.crowd?.(),
  animals: () => prefs.animals !== false,
  mobs: () => prefs.mobs !== false,
  decor: () => !!(prefs.snow || prefs.garland),
  snowy: () => !!prefs.snow,
  onHelp: () => openYardHelp(),
  onChange: () => window.osyPlayer?.publish?.(),
  onStat: () => { if (!$('#profile').hidden) window.osyPlayer?.render?.(); },
});
window.osyYardHit = (x, y, vx, vy, r) => yard.hit(x, y, vx, vy, r);
window.osyYardSummary = () => yard.summary();
window.osyYardStats = () => yard.stats();
window.osyYardSpot = name => yard.spot(name);

function openYardHelp() { if (!$('#yardHelp').open) $('#yardHelp').showModal(); }
$('#yardHelpOpen').onclick = () => openYardHelp();
$('#yardHelpClose').onclick = () => $('#yardHelp').close();
$('#yardHelpTry').onclick = () => { $('#yardHelp').close(); $('#gameShortcut').click(); };

// Тем, кто обновился, один раз показываем, что нового во дворе. Новичкам хватает приветствия.
const NEWS_KEY = 'osy-yard-news-2';
$('#whatsNewClose').onclick = () => $('#whatsNew').close();
$('#whatsNewHelp').onclick = () => { $('#whatsNew').close(); openYardHelp(); };
setTimeout(() => {
  if (localStorage.getItem(NEWS_KEY) || !state.onboardingComplete || document.querySelector('dialog[open]')) return;
  localStorage.setItem(NEWS_KEY, '1');
  $('#whatsNew').showModal();
}, 5000);

// Занятие вашего человечка: по очереди, одно и то же или просто гуляет.
$('#prefHobby').value = prefs.hobby || 'cycle';
$('#prefHobby').onchange = e => {
  prefs.hobby = e.target.value; savePrefs();
  if (prefs.hobby !== 'cycle') window.osyPlayer.crowd?.()?.hobby('', prefs.hobby === 'none' ? null : prefs.hobby);
};