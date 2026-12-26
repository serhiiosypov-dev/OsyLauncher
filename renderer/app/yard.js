const yard = window.osyYard.create($('#world'), scene, {
  before: $('#sceneFolk'),
  folk: () => window.osyPlayer.crowd?.(),
  animals: () => prefs.animals !== false,
  decor: () => !!(prefs.snow || prefs.garland),
  snowy: () => !!prefs.snow && winterNow(),
  onHelp: () => openYardHelp(),
  onChange: () => window.osyPlayer?.publish?.(),
  onStat: () => { if (!$('#profile').hidden) window.osyPlayer?.render?.(); },
});
window.osyYardHit = (x, y, vx, vy, r) => yard.hit(x, y, vx, vy, r);
window.osyYardSummary = () => yard.summary();
window.osyYardStats = () => yard.stats();
window.osyYardSpot = name => yard.spot(name);
window.osyYardBeat = () => yard?.beat();
window.osyYardWeather = name => yard.weather(name);
window.osyYardPlace = healed => yard.place(healed);

function openYardHelp() { if (!$('#yardHelp').open) $('#yardHelp').showModal(); }
$('#yardHelpOpen').onclick = () => openYardHelp();
$('#yardHelpClose').onclick = () => $('#yardHelp').close();
$('#yardHelpTry').onclick = () => { $('#yardHelp').close(); $('#gameShortcut').click(); };

const NEWS_KEY = 'osy-yard-news-5';
$('#whatsNewClose').onclick = () => $('#whatsNew').close();
$('#whatsNewHelp').onclick = () => { $('#whatsNew').close(); openYardHelp(); };
setTimeout(() => {
  if (localStorage.getItem(NEWS_KEY) || !state.onboardingComplete || document.querySelector('dialog[open]')) return;
  localStorage.setItem(NEWS_KEY, '1');
  $('#whatsNew').showModal();
}, 5000);

$('#prefHobby').value = prefs.hobby || 'cycle';
$('#prefHobby').onchange = e => {
  prefs.hobby = e.target.value; savePrefs();
  if (prefs.hobby !== 'cycle') window.osyPlayer.crowd?.()?.hobby('', prefs.hobby === 'none' ? null : prefs.hobby);
};