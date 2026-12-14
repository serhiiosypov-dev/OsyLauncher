// Значки вкладок и разделов: предметы 12×12, нарисованные буквами. Точка — прозрачно.
(() => {
  const ART = {
    hand: [{ o: '#3b2a1e', s: '#e3b48c', d: '#c48b62' },
      '....oo......', '...osso.....', '...osso.oo..', '...ossooss..', '.oo.ossosso.', 'ossoosssssoo', 'osssssssssdo', '.ossssssssdo', '..osssssddo.', '...ossssdo..', '....oooooo..', '............'],
    bricks: [{ o: '#4a2219', r: '#a5523e', l: '#c26a52', m: '#cfc6bb' },
      '............', '.mmmmmmmmmm.', '.rlrrmrlrrm.', '.rrrrmrrrrm.', '.mmmmmmmmmm.', '.rmrlrrmrlr.', '.rmrrrrmrrr.', '.mmmmmmmmmm.', '.rlrrmrlrrm.', '.rrrrmrrrrm.', '.mmmmmmmmmm.', '............'],
    bauble: [{ o: '#5a1c1c', r: '#d8403a', l: '#f07a6a', w: '#ffffff', y: '#e9b949', k: '#7a5a20' },
      '.....kk.....', '....yyyy....', '....oyyo....', '...orrrro...', '..orwlrrro..', '.orwlrrrrro.', '.orllrrrrro.', '.orrrrrrrro.', '.orrrrrrrro.', '..orrrrrro..', '...orrrro...', '....oooo....'],
    help: [{ o: '#1f3b5c', b: '#4f86c6', w: '#ffffff' },
      '............', '...oooooo...', '..obbbbbbo..', '.obbwwwwbbo.', '.obwbbbbwbo.', '.obbbbbwwbo.', '.obbbbwbbbo.', '.obbbbwbbbo.', '.obbbbbbbbo.', '..obbwbbbo..', '...oooooo...', '............'],
    rocket: [{ o: '#4a1a1a', r: '#d8403a', w: '#e9e6dc', s: '#8a6438', y: '#ffc83d', f: '#ff7a2a' },
      '......y.....', '...y..f..y..', '.....rrr....', '....rrwrr...', '....rwwwr...', '....rrwrr...', '....rrrrr...', '....rwrwr...', '.....sss....', '.....s.s....', '.....f.f....', '............'],
    star: [{ o: '#7a5a10', y: '#ffd84a', l: '#fff2a8' },
      '.....oo.....', '.....yy.....', '....oyyo....', 'oooyylyyyooo', '.oyyllyyyyo.', '..oyyyyyyo..', '...oyyyyo...', '..oyyooyyo..', '..oyo..oyo..', '.oo......oo.', '............', '............'],
    dog: [{ f: '#b07a3e', l: '#d6a96c', d: '#7d5226', k: '#1d1d1d', r: '#d8403a' },
      '............', '............', '.......dff..', '.......fkfll', 'f......ffflk', '.f....rfff..', '.fffffffff..', '.fllllllff..', '.d.d....d.d.', '.d.d....d.d.', '............', '............'],
    sheep: [{ o: '#3a3634', w: '#ecebe6', g: '#cfccc4', s: '#d9b9a3', e: '#2a2a2a', l: '#6a5f58' },
      '............', '............', '..gwwgwwg...', '.gwwwwwwwgww', '.wwgwwwgwwss', '.wwwwwgwwwse', '.gwwwgwwwwss', '..wwwwwwww..', '..ll.ll.ll..', '..ll.ll.ll..', '............', '............'],
    creeper: [{ g: '#5fae4a', d: '#3f7f33', l: '#8fd47a', k: '#1d1d1d' },
      '............', '..gldggldg..', '..gkkggkkg..', '..gkkggkkg..', '..ggdkkdgg..', '..gdkkkkgd..', '..ggkggkgg..', '...dgglg....', '...glgdg....', '..dgg.gdg...', '..ggd.dgg...', '............'],
    tree: [{ g: '#2f6b3a', l: '#4f9a52', t: '#6b4a2a', y: '#ffd84a', r: '#d8403a', b: '#4cc3ff' },
      '.....yy.....', '.....gg.....', '....glgg....', '...ggrggg...', '....ggbg....', '...glggggg..', '..ggyggrggg.', '...gggggg...', '..gbgglggrg.', '.ggggggggggg', '.....tt.....', '.....tt.....'],
    snowman: [{ w: '#f4f6f9', s: '#c9d6e4', k: '#1d1d1d', o: '#ff8a2a', t: '#6b4a2a' },
      '....wwww....', '...wkwwkw...', '...wwwwoo...', '....wsww....', '.t.wwwwww.t.', '..twwkwwwwt.', '...wwwwwws..', '..wwwwwwwww.', '.wwwwkwwwwws', '.wwwwwwwwwss', '..wwwwwwwss.', '...sssssss..'],
    chest: [{ o: '#3a2612', b: '#8f6230', c: '#b9874a', y: '#ded9c8' },
      '............', '.oooooooooo.', '.obbbbbbbbo.', '.obccccccbo.', '.obbbbbbbbo.', '.ooooyyoooo.', '.obbbyybbbo.', '.obccyyccbo.', '.obccccccbo.', '.obbbbbbbbo.', '.oooooooooo.', '............'],
    heads: [{ h: '#3d2a1d', s: '#c98f68', w: '#f4f2ee', e: '#34456b', m: '#8a5538', g: '#b07a3c', t: '#e6b892', k: '#3f7a3a' },
      '............', '.hhhhhh.....', '.hssssh.....', '.wessew.....', '.ssmmss.....', '.ssssgggggg.', '.....gggggg.', '.....gttttg.', '.....wkttkw.', '.....ttmmtt.', '.....tttttt.', '............'],
    steve: [{ h: '#3d2a1d', s: '#c98f68', d: '#a8714f', w: '#f4f2ee', e: '#34456b', m: '#8a5538' },
      '............', '..hhhhhhhh..', '..hhhhhhhh..', '..hssssssh..', '..ssssssss..', '..swessews..', '..ssssssss..', '..sssddsss..', '..ssmmmmss..', '..dddddddd..', '............', '............'],
    brush: [{ h: '#8a5a2b', g: '#b8b8b8', p: '#4a8fe0' },
      '..........hh', '.........hhh', '........hhh.', '.......hhh..', '......hhh...', '.....ggg....', '....ggg.....', '...ppp......', '..pppp......', '.pppp.......', '.ppp........', '............'],
    bucket: [{ o: '#3a3c41', p: '#4a8fe0', s: '#9ea3ab', l: '#d4d8de' },
      '............', '.oooooooooo.', '.oppppppppo.', '.osssssssso.', '..osssssso..', '..osllssso..', '..osllssso..', '..osssssso..', '...osssso...', '...oooooo...', '..........p.', '.........ppp'],
    eraser: [{ o: '#3a3c41', p: '#f19bb0', b: '#5b8fd6', d: '#c46f86' },
      '............', '............', '............', '............', '..oooooooo..', '.opppppbbbo.', '.opppppbbbo.', '.opppppbbbo.', '..oooooooo..', '.d..d.......', '............', '............'],
    pipette: [{ k: '#3a3c41', g: '#9ea3ab', w: '#d4e6f2', p: '#4a8fe0' },
      '.........kk.', '........kkkk', '.......gkkk.', '......wgg...', '.....www....', '....www.....', '...www......', '..pww.......', '.pp.........', '.p..........', '............', '............'],
    undo: [{ a: '#e6e6e6' },
      '............', '...a........', '..aa........', '.aaaaaaaa...', '.aaaaaaaaa..', '..aa....aaa.', '...a.....aa.', '.........aa.', '........aaa.', '....aaaaaa..', '....aaaaa...', '............'],
    redo: [{ a: '#e6e6e6' },
      '............', '........a...', '........aa..', '...aaaaaaaa.', '..aaaaaaaaa.', '.aaa....aa..', '.aa.....a...', '.aa.........', '.aaa........', '..aaaaaa....', '...aaaaa....', '............'],
    turnleft: [{ a: '#e6e6e6' },
      '............', '...a........', '..aa........', '.aaaaaaa....', '.aaaaaaaa...', '..aa...aaa..', '...a....aa..', '........aa..', '........aa..', '........aa..', '........aa..', '............'],
    turnright: [{ a: '#e6e6e6' },
      '............', '........a...', '........aa..', '....aaaaaaa.', '...aaaaaaaa.', '..aaa...aa..', '..aa....a...', '..aa........', '..aa........', '..aa........', '..aa........', '............'],
    figure: [{ h: '#3d2a1d', s: '#c98f68', c: '#3fa7a0', l: '#3b4a9a', d: '#5a5e66' },
      '....hhhh....', '....ssss....', '....ssss....', '..cccccccc..', '..cccccccc..', '..sccccccs..', '..sccccccs..', '....llll....', '....llll....', '....llll....', '....dddd....', '............'],
    mirror: [{ a: '#e6e6e6', b: '#8a8d93', d: '#8a8d93' },
      '......d.....', '............', '....a.d.b...', '...aa...bb..', '..aaa.d.bbb.', '.aaaa...bbbb', '.aaaa.d.bbbb', '..aaa...bbb.', '...aa.d.bb..', '....a...b...', '......d.....', '............'],
    grid: [{ o: '#cfd2d6', l: '#5a5e66' },
      '............', '.ooooooooooo', '.ollllollllo', '.ollllollllo', '.ollllollllo', '.ollllollllo', '.ooooooooooo', '.ollllollllo', '.ollllollllo', '.ollllollllo', '.ollllollllo', '.ooooooooooo'],
    tunic: [{ o: '#173d3a', a: '#3f8f88', b: '#2f6f6a', c: '#5fb4ab' },
      '............', '..oo....oo..', '.oacoooocao.', 'oaaccccccaao', 'oaaaaccaaaao', 'obbaaaaaabbo', '.oobaaaaboo.', '..obaaaabo..', '..obaaaabo..', '..obaaaabo..', '..obbbbbbo..', '..oooooooo..'],
    lever: [{ k: '#4d4f53', j: '#7b7d80', l: '#9fa1a4', s: '#6b4a2a', t: '#9a6f40', r: '#d8403a' },
      '............', '........rr..', '........rr..', '.......tt...', '......tts...', '......ts....', '.....tts....', '..kkkkkkkk..', '.kjljjlljlk.', '.kllkjljkjk.', '.kjjljkjllk.', '.kkkkkkkkkk.'],
    painting: [{ o: '#4f3a20', f: '#8a6a42', s: '#74aee4', g: '#6fa35c', d: '#3d6b38', y: '#ffe894', w: '#ffffff' },
      '............', '.ffffffffff.', '.fssssssyyf.', '.fswwsssyyf.', '.fssssssssf.', '.fsssgsssgf.', '.fssgggsggf.', '.fggggggggf.', '.fggdgggdgf.', '.fddddddddf.', '.oooooooooo.', '............'],
    furnace: [{ k: '#3c3e42', j: '#6d6f73', l: '#8d8f93', d: '#232427', f: '#ffb13b', r: '#e0602a' },
      '............', '.llllllllll.', '.ljjjjjjjjl.', '.ljkkkkkkjl.', '.ljkddddkjl.', '.ljjjjjjjjl.', '.ljkkkkkkjl.', '.ljkdffdkjl.', '.ljkfrrfkjl.', '.ljkrffrkjl.', '.kkkkkkkkkk.', '............'],
    note: [{ o: '#3f2417', b: '#7a4a2e', c: '#935c3a', n: '#f0e6d0' },
      '............', '.oooooooooo.', '.obcbccbcbo.', '.ocbbnnnbbo.', '.obcbnbnbco.', '.ocbbnbnbco.', '.obbbnbbcbo.', '.obnnnbbbco.', '.ocnnnbcbbo.', '.obcbbcbcbo.', '.oooooooooo.', '............'],
    table: [{ o: '#3f2b18', a: '#c09459', b: '#8a6438', c: '#6b4a2a', t: '#a9abae' },
      '............', '.aaaaaaaaaa.', '.abaabaabaa.', '.oooooooooo.', '.bccbbbbccb.', '.bttbbcbttb.', '.btcbbcbtcb.', '.bccbbcbccb.', '.bbcbbcbbcb.', '.bbcbbcbbcb.', '.oooooooooo.', '............'],
    compass: [{ o: '#4d4f53', l: '#b5b7ba', d: '#2c2e33', r: '#e0483f', w: '#e9e6dc' },
      '............', '....oooo....', '..oolllloo..', '.olddddddlo.', '.olddddrdlo.', 'oldddrrdddlo', 'olddwwddddlo', '.oldwddddlo.', '.olddddddlo.', '..oolllloo..', '....oooo....', '............'],
    folder: [{ o: '#6b4a1e', y: '#e9b949', d: '#c48f2c', l: '#f6d77a' },
      '............', '............', '.oooo.......', '.ollyo......', '.oyyyoooooo.', '.oyyyyyyyyo.', '.oddddddddo.', '.oyyyyyyyyo.', '.oyyyyyyyyo.', '.oddddddddo.', '.oooooooooo.', '............'],
    dots: [{ l: '#d9d9d9', s: '#7a7a7a' },
      '............', '............', '............', '............', '............', '.ll..ll..ll.', '.ll..ll..ll.', '.ss..ss..ss.', '............', '............', '............', '............'],
    nametag: [{ o: '#5b3a1e', t: '#d8d2c2', w: '#6a6a6a', k: '#2a2a2a', s: '#9a9a9a' },
      '............', '............', '.s..........', '..sooooooooo', '.otttttttto.', 'okttwwwwwto.', '.otttttttto.', '..ooooooooo.', '............', '............', '............', '............'],
    copy: [{ o: '#4a4e57', w: '#f1efe8', l: '#b8b4a8' },
      '............', '.oooooo.....', '.owwwwo.....', '.ollllo.....', '.owwooooooo.', '.ollowwwwwo.', '.owwolllllo.', '.oooowwwwwo.', '....olllllo.', '....owwwwwo.', '....ooooooo.', '............'],
    map: [{ p: '#c9b58a', g: '#6fa35c', d: '#3d6b38', b: '#4f86c6', r: '#d8403a' },
      '............', '.pppppppppp.', '.pggbbbbggp.', '.pgggbbgggp.', '.pdgggggggp.', '.pggrgggdgp.', '.pbggggggbp.', '.pbbgggdbbp.', '.pbbbggbbbp.', '.pbbbbbbbbp.', '.pppppppppp.', '............'],
    barrier: [{ r: '#d8403a' },
      '............', '...rrrrrr...', '..rr....rr..', '.r.....rr.r.', '.r....rr..r.', '.r...rr...r.', '.r..rr....r.', '.r.rr.....r.', '.rrr......r.', '..rr....rr..', '...rrrrrr...', '............'],
    barrel: [{ o: '#3a2612', b: '#9a6a35', c: '#7a5128', k: '#5d5f63' },
      '............', '..oooooooo..', '.obbbbbbbbo.', '.okkkkkkkko.', '.obcbbcbbco.', '.obcbbcbbco.', '.okkkkkkkko.', '.obcbbcbbco.', '.obcbbcbbco.', '.okkkkkkkko.', '..oooooooo..', '............'],
    pearl: [{ o: '#0d3b36', c: '#2f8f7d', l: '#8fe3cf', w: '#e6fff8', d: '#1f6b5e', e: '#154c43' },
      '............', '............', '....oooo....', '...occcco...', '..ocwlccco..', '..ocllcddo..', '..occcdddo..', '..occdddeo..', '...odddeo...', '....oooo....', '............', '............'],
    anvil: [{ o: '#2a2c30', l: '#8a8d93', d: '#55585e' },
      '............', '............', 'oooooooooo..', 'olllllllllo.', '.oodddddddo.', '...oddddo...', '....oddo....', '....oddo....', '..oolllloo..', '.ollllllllo.', '.oooooooooo.', '............'],
    up: [{ o: '#2f4a1a', g: '#8fc35a' },
      '............', '.....oo.....', '....oggo....', '...oggggo...', '..oggggggo..', '.oooggggooo.', '...oggggo...', '...oggggo...', '...oggggo...', '...oggggo...', '...oooooo...', '............'],
    down: [{ o: '#2f4a1a', g: '#8fc35a' },
      '............', '...oooooo...', '...oggggo...', '...oggggo...', '...oggggo...', '...oggggo...', '.oooggggooo.', '..oggggggo..', '...oggggo...', '....oggo....', '.....oo.....', '............'],
    tnt: [{ r: '#d8403a', d: '#a52a24', w: '#ece8de', k: '#2a2a2a', s: '#6b4a2a', f: '#ffb13b' },
      '......f.....', '......s.....', '.rrrrrrrrrr.', '.rdrrrdrrrd.', '.rrrrrrrrrr.', '.wwwwwwwwww.', '.wkkkwkwkkk.', '.wwkwwkkwkw.', '.wwwwwwwwww.', '.rrrrrrrrrr.', '.rdrrrdrrrd.', '............'],
    hopper: [{ o: '#2c2e33', l: '#6d7076', d: '#3a3c41' },
      '............', '.oooooooooo.', '.ollllllllo.', '.olddddddlo.', '.ollllllllo.', '..oolllloo..', '...ollllo...', '....ollo....', '....ollo....', '.....oo.....', '............', '............'],
    book: [{ o: '#3a1d12', b: '#8b4a2b', y: '#e6c35c', w: '#ece8de' },
      '............', '..ooooooooo.', '.obbbbbbbbo.', '.obyyyyyybo.', '.obbbbbbbbo.', '.obbbbbbbbo.', '.obbyybbbbo.', '.obbbbbbbbo.', '.obbbbbbbbo.', '.owwwwwwwwo.', '..ooooooooo.', '............'],
    door: [{ w: '#a8c6d8', b: '#a5783f', o: '#5a3c1c', k: '#2a2a2a' },
      '............', '..oooooooo..', '..owwoowwo..', '..owwoowwo..', '..oooooooo..', '..obbobbbo..', '..obbobbko..', '..obbobbbo..', '..oooooooo..', '..obbobbbo..', '..oooooooo..', '............'],    trophy: [{ o: '#6b4a12', y: '#f2c94c', l: '#fff0a8', d: '#c79a26', b: '#5a3c1c' },
      '............', '.oooooooooo.', 'oylyyyyyyyyo', 'oyo.yyyyd.yo', 'oyo.lyyyd.yo', '.oo.yyyyd.o.', '...oyyyydo..', '....oyydo...', '.....oyo....', '....oyydo...', '...bbbbbbb..', '...bbbbbbb..'],
    pickaxe: [{ o: '#2a2c30', d: '#4fc7c2', l: '#b7f3ee', h: '#8a6a42', s: '#5f4729' },
      '............', '..ooooooo...', '.oldddddlo..', '.odooooodo..', '..o...oshdo.', '.......ohdo.', '......ohho..', '.....ohho...', '....ohho....', '...ohho.....', '..ohso......', '..oo........'],
    sword: [{ o: '#2a2c30', l: '#e9edf0', m: '#b8c0c8', h: '#8a6a42', g: '#5f4729', y: '#e2b93b' },
      '..........oo', '.........olo', '........olmo', '.......olmo.', '......olmo..', '.....olmo...', '.oo.olmo....', '.oyoomo.....', '..oyyo......', '..ohyyo.....', '.ohgo.yo....', '.oo...oo....'],
    boots: [{ o: '#3a2414', b: '#8b5a2b', l: '#b07a43', d: '#6b4220' },
      '............', '............', '.oooo..oooo.', '.oblo..oblo.', '.oblo..oblo.', '.oblo..oblo.', '.obloo.obloo', '.obllbooblll', '.oddddoodddd', '.oooooooooo.', '............', '............'],
    diamond: [{ o: '#14504d', d: '#2fb8b0', l: '#a8f4ee', w: '#ffffff', m: '#1f8a84' },
      '............', '............', '...oooooo...', '..olwlddmo..', '.olwlddddmo.', 'odddddddddmo', '.odddddddmo.', '..odddddmo..', '...odddmo...', '....odmo....', '.....oo.....', '............'],
    fish: [{ o: '#1f3a4a', b: '#5a9bc0', l: '#a9d4ea', e: '#111111', t: '#3d7396' },
      '............', '............', '............', '...oooo...oo', '..obbbbo.oto', '.obellbbootb', '.obblbbbbto.', '.obbbbbbootb', '..obbbbo.oto', '...oooo...oo', '............', '............'],
    skull: [{ o: '#3a3a3a', w: '#e8e4d8', s: '#bdb8aa', e: '#1a1a1a' },
      '............', '..oooooooo..', '.owwwwwwwwo.', '.owwwwwwwwo.', '.oweewweewo.', '.oweewweewo.', '.owwwwwwwwo.', '.osswweswso.', '..owwswwwo..', '..owswswso..', '..oooooooo..', '............'],
    snowball: [{ o: '#7a92ad', w: '#ffffff', s: '#cfe0f0', d: '#a8bfd8' },
      '............', '............', '....oooo....', '...owwwso...', '..owwwwsso..', '..owwwssso..', '..owwsssdo..', '..osssssdo..', '...osdddo...', '....oooo....', '............', '............'],
    clock: [{ o: '#6b4a12', g: '#e2b93b', l: '#fbe58a', d: '#1f2b44', s: '#f6d77a', w: '#9fd6ff' },
      '............', '...oooooo...', '..ogllllgo..', '.oglddddlgo.', '.olddwwddlo.', '.olddwwddlo.', '.olsssssslo.', '.olssddsslo.', '.oglssssglo.', '..ogllllgo..', '...oooooo...', '............'],
    calendar: [{ o: '#3a3a3a', r: '#d8403a', p: '#f1efe8', g: '#86b84f', k: '#9a9a9a' },
      '............', '..o....o....', '.oroooorooo.', '.orrrrrrrro.', '.opppppppppo', '.opgkpgkpgpo', '.opppppppppo', '.opgkpgkpkpo', '.opppppppppo', '.opkpkpppppo', '.ooooooooooo', '............'],  };
  const made = {};
  function icon(name) {
    if (made[name]) return made[name];
    const [ink, ...rows] = ART[name], canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = canvas.height = 12;
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ink[ch]) { c.fillStyle = ink[ch]; c.fillRect(x, y, 1, 1); } }));
    return made[name] = canvas.toDataURL();
  }
  const html = name => `<img class="px" src="${icon(name)}" alt="">`;
  // Курсор из значка: вдвое крупнее, с тёмной обводкой; краска (буква p) — выбранного цвета.
  function cursor(name, paint) {
    const [ink, ...rows] = ART[name], canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = canvas.height = 28;
    const dots = []; rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ink[ch]) dots.push([x, y, ch === 'p' && paint ? paint : ink[ch]]); }));
    c.fillStyle = 'rgb(0 0 0 / .75)'; for (const [x, y] of dots) c.fillRect(x * 2, y * 2, 6, 6);
    for (const [x, y, color] of dots) { c.fillStyle = color; c.fillRect(x * 2 + 2, y * 2 + 2, 2, 2); }
    return canvas.toDataURL();
  }
  document.querySelectorAll('[data-px]').forEach(img => { img.src = icon(img.dataset.px); });

  // Картинка мира с фигурками: карточка друга, окно входа, свой аккаунт.
  // people: [{ skin, slim, at }], at — место по ширине от 0 до 1.
  async function postcard(canvas, { id, biome, people = [], scale = 2 }) {
    const key = JSON.stringify([id, biome, canvas.clientWidth, canvas.clientHeight, people.map(p => [p.skin?.length, p.skin?.slice(-40), p.slim, p.at])]);
    if (canvas.osyKey === key) return;
    canvas.osyKey = key;
    const land = window.osyScene.view(canvas, { id, biome, scale });
    if (!land) { canvas.osyKey = ''; return; }
    const c = canvas.getContext('2d');
    for (const person of people) {
      const figure = document.createElement('canvas'); figure.width = 16; figure.height = 32;
      try { await window.osySkin.flat(figure, person.skin, person.slim); } catch { continue; }
      if (canvas.osyKey !== key) return;
      const x = Math.round(canvas.width * person.at - 8);
      c.drawImage(figure, x, Math.min(land.groundAt(x + 4), land.groundAt(x + 12)) - 32);
    }
  }
  window.osyPixels = { icon, html, cursor, postcard };
})();