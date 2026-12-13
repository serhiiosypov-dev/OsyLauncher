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

function openYardHelp() { if (!$('#yardHelp').open) $('#yardHelp').showModal(); }
$('#yardHelpOpen').onclick = () => openYardHelp();
$('#yardHelpClose').onclick = () => $('#yardHelp').close();
$('#yardHelpTry').onclick = () => { $('#yardHelp').close(); $('#gameShortcut').click(); };

// Тем, кто обновился, один раз рассказываем, что двор ожил.
setTimeout(() => {
  if (localStorage.getItem('osy-yard-news') || !state.onboardingComplete) return;
  localStorage.setItem('osy-yard-news', '1');
  toast(window.osyT('Главная ожила: звери, снеговики, ёлка, мобы ночью и салют.'), [window.osyT('Что можно делать'), openYardHelp]);
}, 6000);
