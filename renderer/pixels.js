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
    chest: [{ o: '#3a2612', b: '#9a6a35', c: '#c08d4c', d: '#7a5128', y: '#efe6c8', k: '#8a8778' },
      '................', '................', '.oooooooooooooo.', '.occcccccccccco.', '.obbbbbbbbbbbbo.', '.obbbbbbbbbbbbo.', '.obbbbbyybbbbbo.', '.oooooyyyyooooo.', '.occcckyykcccco.', '.obbbbbkkbbbbbo.', '.obbbbbbbbbbbbo.', '.obddddddddddbo.', '.obbbbbbbbbbbbo.', '.oddddddddddddo.', '.oooooooooooooo.', '................'],
    heads: [{ h: '#4a3324', s: '#c98f68', w: '#f4f2ee', e: '#34456b', m: '#8a5538', d: '#a8714f', g: '#c98442', t: '#eec09a', k: '#3f7a3a', n: '#cf9871' },
      '................', '..hhhhhhhh......', '..hhhhhhhh......', '..hssssssh......', '..ssssssss......', '..wessssew......', '..sssssgggggggg.', '..ssmmmgggggggg.', '..ssssdgttttttg.', '.......tttttttt.', '.......wkttttkw.', '.......tttnnttt.', '.......ttmmmmtt.', '.......tttttttt.', '................', '................'],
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
    tunic: [{ o: '#1d4a46', a: '#3f9f97', b: '#2f746e', c: '#6cc9bf' },
      '................', '...aa......aa...', '..acco....occa..', '.aaccaooooaccaa.', 'aaaaccccccccaaaa', 'aabaaaaaaaaaabaa', 'abb.aaaaaaaa.bba', 'bb..aaaaaaaa..bb', '....acaaaaca....', '....aaaaaaaa....', '....aaaaaaaa....', '....baaaaaab....', '....baaaaaab....', '....bbbbbbbb....', '................', '................'],
    lever: [{ k: '#4d4f53', j: '#7b7d80', l: '#a6a8ab', s: '#6b4a2a', t: '#a87a48', r: '#e0483f' },
      '................', '..........rrr...', '..........rrr...', '.........trr....', '........tts.....', '........ts......', '.......tts......', '......tts.......', '......ts........', '..jjjjjjjjjjjj..', '..jljjkjjljjkj..', '..kjjljjkjjjlk..', '..jkjjjljjkjjj..', '..jjlkjjjjjlkj..', '..kkkkkkkkkkkk..', '................'],
    painting: [{ f: '#9a7446', s: '#74b4ea', g: '#76b060', d: '#4a7d42', y: '#ffe894', w: '#ffffff', l: '#3f7d3a', t: '#6b4a2a', m: '#8fa0b8' },
      '................', '.ffffffffffffff.', '.fssssssssssssf.', '.fsswwsssssyysf.', '.fswwwwssssyysf.', '.fssssssssssssf.', '.fsssslsssssssf.', '.fssslllsssmssf.', '.fsslllllsmmmsf.', '.fgslllllmmmmmf.', '.fggggtgggggggf.', '.fggggtggdgggdf.', '.fgdgggggggdggf.', '.fddddddddddddf.', '.ffffffffffffff.', '................'],
    furnace: [{ k: '#3c3e42', j: '#6d6f73', l: '#8d8f93', d: '#232427', f: '#ffb13b', r: '#e0602a' },
      '............', '.llllllllll.', '.ljjjjjjjjl.', '.ljkkkkkkjl.', '.ljkddddkjl.', '.ljjjjjjjjl.', '.ljkkkkkkjl.', '.ljkdffdkjl.', '.ljkfrrfkjl.', '.ljkrffrkjl.', '.kkkkkkkkkk.', '............'],
    note: [{ o: '#3f2417', b: '#7a4a2e', c: '#935c3a', n: '#f0e6d0' },
      '............', '.oooooooooo.', '.obcbccbcbo.', '.ocbbnnnbbo.', '.obcbnbnbco.', '.ocbbnbnbco.', '.obbbnbbcbo.', '.obnnnbbbco.', '.ocnnnbcbbo.', '.obcbbcbcbo.', '.oooooooooo.', '............'],
    table: [{ o: '#3f2b18', a: '#c09459', b: '#8a6438', c: '#6b4a2a', t: '#a9abae' },
      '............', '.aaaaaaaaaa.', '.abaabaabaa.', '.oooooooooo.', '.bccbbbbccb.', '.bttbbcbttb.', '.btcbbcbtcb.', '.bccbbcbccb.', '.bbcbbcbbcb.', '.bbcbbcbbcb.', '.oooooooooo.', '............'],
    compass: [{ g: '#d8a93a', d: '#2b3a56', r: '#ea4f44', w: '#f1eee4' },
      '................', '.....gggggg.....', '...ggddddddgg...', '..gddddddddddg..', '..gdddddddrrdg..', '.gddddddrrrdddg.', '.gdddddrrrddddg.', '.gddddwwrdddddg.', '.gdddwwwddddddg.', '.gddwwwdddddddg.', '.gdwwdddddddddg.', '..gddddddddddg..', '..gddddddddddg..', '...ggddddddgg...', '.....gggggg.....', '................'],
    folder: [{ o: '#7a5418', y: '#efbd4e', d: '#c98f2e', l: '#fbe08a', w: '#f4f0e4' },
      '................', '................', '..ooooo.........', '.olllllo........', '.oyyyyyooooooo..', '.oyywwwwwwwwyo..', '.oywwwwwwwwwyo..', '.oooooooooooooo.', '.ollllllllllllo.', '.oyyyyyyyyyyyyo.', '.oyyyyyyyyyyyyo.', '.oyyyyyyyyyyyyo.', '.oyyyyyyyyyyyyo.', '.oddddddddddddo.', '..oooooooooooo..', '................'],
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
      '............', '..oooooooo..', '..owwoowwo..', '..owwoowwo..', '..oooooooo..', '..obbobbbo..', '..obbobbko..', '..obbobbbo..', '..oooooooo..', '..obbobbbo..', '..oooooooo..', '............'],
    gear: [{ m: '#aeb6bf', d: '#7d858f' },
      '................', '......mmmm......', '..mm..mmmm..mm..', '..mmmmmmmmmmmm..', '...mmmmmmmmmm...', '...mmmddddmmm...', '.mmmmd....dmmmm.', '.mmmd......dmmm.', '.mmmd......dmmm.', '.mmmmd....dmmmm.', '...mmmddddmmm...', '...mmmmmmmmmm...', '..mmmmmmmmmmmm..', '..mm..mmmm..mm..', '......mmmm......', '................'],
    trophy: [{ o: '#fff0a8', y: '#f2c94c', l: '#fff0a8', d: '#c79a26', b: '#5a3c1c', c: '#8a6438' },
      '................', '..oooooooooooo..', '.yolyyyyyyyydoy.', '.y.lyyyyyyyyd.y.', '.y.lyyyyyyyyd.y.', '.yylyyyyyyyydyy.', '...lyyyyyyyyd...', '....lyyyyyyd....', '.....lyyyyd.....', '......yydd......', '.......yd.......', '......lyyd......', '....bbbbbbbb....', '....bccccccb....', '...bbbbbbbbbb...', '................'],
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
      '............', '..o....o....', '.oroooorooo.', '.orrrrrrrro.', '.opppppppppo', '.opgkpgkpgpo', '.opppppppppo', '.opgkpgkpkpo', '.opppppppppo', '.opkpkpppppo', '.ooooooooooo', '............'],
    apple: [{ r: '#e0403a', l: '#ff8a7a', d: '#a32a2a', s: '#6b4a2a', g: '#6fae3c' },
      '............', '......s.....', '.....sgg....', '..rrrsgrr...', '.rllrrrrrd..', '.rlrrrrrrd..', '.rrrrrrrrd..', '.rrrrrrrrd..', '..rrrrrrd...', '..rrrrrdd...', '...dd.dd....', '............'],
    coal: [{ k: '#33343a', l: '#5b5d66', d: '#232429' },
      '............', '............', '....llk.....', '...lkkkkk...', '..lkklkkkd..', '..kkkkkkkd..', '.lkkkdkkkkd.', '.kkkkkklkkd.', '.dkkdkkkkdd.', '..ddkkkddd..', '....ddd.....', '............'],
    ingot: [{ l: '#ffffff', m: '#d9dcdf', d: '#9ba1a8' },
      '............', '............', '............', '....llllll..', '...lmmmmmmd.', '..lmmmmmmdd.', '.lmmmmmmddd.', '.mmmmmmmdd..', '.dddddddd...', '............', '............', '............'],
    drumstick: [{ b: '#c9803f', l: '#e8ab63', d: '#94562a', w: '#f3ece0' },
      '............', '......bbbb..', '.....bllbbb.', '....bllbbbd.', '....blbbbbd.', '....bbbbbdd.', '....bbbbdd..', '...wbddd....', '..ww........', '.www........', '..w.........', '............'],
  };
  const made = {};
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const shade = (c, k) => c.map(v => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  function raster(name, swap) {
    const [ink, ...rows] = ART[name], n = rows.length, pad = n === 12 ? 1 : 0, size = n + pad * 2;
    const paint = { ...ink, ...swap }, canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = canvas.height = size;
    const at = (x, y) => { const hex = paint[rows[y]?.[x]]; return hex ? rgb(hex) : null; };
    const body = (x, y) => { const p = at(x, y); return !!p && p[0] * .3 + p[1] * .59 + p[2] * .11 > 72; };
    for (let y = -pad; y < n + pad; y++) for (let x = -pad; x < n + pad; x++) {
      const p = at(x, y);
      if (!p) {
        if (!body(x - 1, y) && !body(x + 1, y) && !body(x, y - 1) && !body(x, y + 1)) continue;
        c.fillStyle = 'rgb(18 16 22 / .8)';
      } else {
        const lit = !body(x, y - 1) || !body(x - 1, y), dim = !body(x, y + 1) || !body(x + 1, y);
        c.fillStyle = `rgb(${body(x, y) && lit !== dim ? shade(p, lit ? .2 : -.18) : p})`;
      }
      c.fillRect(x + pad, y + pad, 1, 1);
    }
    return canvas;
  }
  function icon(name) {
    if (made[name]) return made[name];
    const small = raster(name), canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = canvas.height = small.width * 6;
    c.imageSmoothingEnabled = false; c.drawImage(small, 0, 0, canvas.width, canvas.height);
    return made[name] = canvas.toDataURL();
  }
  const html = name => `<img class="px" src="${icon(name)}" alt="">`;
  function cursor(name, paint) {
    const [ink, ...rows] = ART[name], canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = canvas.height = 28;
    const dots = []; rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ink[ch]) dots.push([x, y, ch === 'p' && paint ? paint : ink[ch]]); }));
    c.fillStyle = 'rgb(0 0 0 / .75)'; for (const [x, y] of dots) c.fillRect(x * 2, y * 2, 6, 6);
    for (const [x, y, color] of dots) { c.fillStyle = color; c.fillRect(x * 2 + 2, y * 2 + 2, 2, 2); }
    return canvas.toDataURL();
  }
  document.querySelectorAll('[data-px]').forEach(img => { img.src = icon(img.dataset.px); });

  const { track, wave } = window.osyActs, { MOODS } = window.osyMini, { shape, pen, dusk, shadow, blink } = window.osyArt, fine = window.osyFine, limb = (r, x = 0, y = 0, more) => ({ r, x, y, ...more });
  const DOING = {
    idle: T => ({ mood: 'happy', pose: { armN: limb(.05 + wave(T, .37) * .05), armF: limb(-.03 - wave(T, .37) * .05) } }),
    wave(T) { const c = T % 6, k = track(c, [[0, 0], [.2, 1], [2.1, 1], [2.4, 0]]); return { mood: k > .2 ? 'joy' : 'happy', pose: { up: c < .36 ? Math.sin(c / .36 * Math.PI) * 5 : 0, armF: limb((-2.5 + wave(T, 3.2) * .3) * k, 4 * k, 0, { over: k > .3 }), head: limb(wave(T, 1.6) * .05 * k) } }; },
    play(T) {
      const all = T % 6.2, c = all % .74, dig = all < 4.4; if (!dig) return { mood: 'happy', pose: { armN: limb(-1.45, 2, 0, { over: 1, item: 'pickaxe', ir: -.2 }), head: limb(wave(T, .8) * .05) } };
      const r = track(c, [[0, -.8], [.34, -2.7], [.46, -2.75], [.54, -.55], [.62, -.7], [.74, -.8]]), hit = c - .54;
      return { mood: c > .42 && c < .62 ? 'effort' : 'focus', pose: { lean: track(c, [[0, .05], [.4, -.09], [.54, .15], [.74, .05]]), armN: limb(r, 5, 0, { over: 1, item: 'pickaxe', ir: 1.25 }), armF: limb(r * .5) }, puffs: hit > 0 && ((at, g, x, y, dir) => { for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#9a94a8' : '#6f6a80'; g.fillRect(Math.round(x + dir * (18 + (i - 2) * 30 * hit)), Math.round(y - 3 - (46 + i * 9) * hit + 260 * hit * hit), 2, 2); } }) };
    },
    sleep: T => ({ mood: 'sleep', pose: { sit: 1, armN: limb(-.45), armF: limb(-.4), head: limb(.2 + wave(T, .3) * .035, 2, 2.4 + wave(T, .3) * .7) }, puffs: (at, g, x, y) => { for (let i = 0; i < 2; i++) { const u = (T / 3 + i / 2) % 1; g.globalAlpha = Math.sin(u * Math.PI); at.put(shape('zed', i > 0, '#ffffff'), Math.round(x + 13 + u * 8), Math.round(y - 36 - u * 14)); } g.globalAlpha = 1; } }),
    greet: T => ({ mood: 'joy', pose: { armF: limb(-2.5 + wave(T, 3.2) * .3, 4, 0, { over: 1 }), head: limb(wave(T, 1.6) * .06) } }),
    cheer: T => ({ mood: 'joy', pose: { up: Math.abs(wave(T, .9)) * 7, armN: limb(2.4 + wave(T, 2.4) * .12, -3, 0, { over: 1 }), armF: limb(-2.4 + wave(T, 2.4) * .12, 4, 0, { over: 1 }), legN: limb(.25), legF: limb(-.25) } }),
  };
  const living = new Set(), still = window.matchMedia('(prefers-reduced-motion: reduce)'); let clock = 0;
  function figure(g, who, now, x, y, sky) {
    const T = .8 + who.seed * .37 + (still.matches ? 0 : now / 1000), { mood, pose, puffs } = (DOING[who.doing] || DOING.idle)(T), breath = Math.sin(T * 2.3 + who.seed), face = MOODS[mood], [c, p] = who.pad?.[0].osyD === g.canvas.osyD ? who.pad : who.pad = fine.sheet(76, 76, g.canvas.osyD);
    p.clearRect(0, 0, 76, 76); if (sky) shadow(g, x, y, 20, pose.up || 0);
    window.osyMini.draw(p, who.model, 38, 66, { dir: who.dir, sy: 1 + breath * .013, turn: Math.round(who.dir * (2.6 + 1.4 * wave(T, .13, who.seed / 5))), ...pose, head: { ...pose.head, y: (pose.head?.y || 0) - .5 - breath * .5 }, face: blink(now, who.seed) && !face.eyes ? { ...face, eyes: 'closed' } : face });
    if (sky) dusk(p, sky); g.drawImage(c, x - 38, y - 66); if (puffs) puffs(pen(g), g, x, y, who.dir);
  }
  function paint(canvas, now = performance.now()) {
    const g = canvas.getContext('2d'), { land, sky, people, shelf } = canvas.osyLife; g.clearRect(0, 0, canvas.width, canvas.height); if (land) g.drawImage(land, 0, 0);
    if (shelf) people[0].doing = canvas.closest('button, [role=button]')?.matches(':hover, :focus-visible') ? 'greet' : 'idle';
    for (const who of people) figure(g, who, now, who.x, who.y, sky);
  }
  function stir() {
    if (document.hidden || !document.hasFocus() || still.matches) return;
    for (const canvas of living) { if (!canvas.isConnected) { living.delete(canvas); continue; } if (!canvas.offsetParent) continue; const b = canvas.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight) paint(canvas); }
    if (!living.size) { clearInterval(clock); clock = 0; }
  }
  function enliven(canvas, life) { canvas.osyLife = life; living.add(canvas); paint(canvas); clock ||= setInterval(stir, 50); }
  async function postcard(canvas, { id, biome, people = [], scale = 2 }) {
    const key = JSON.stringify([id, biome, canvas.clientWidth, canvas.clientHeight, people.map(p => [p.skin?.length, p.skin?.slice(-40), p.slim, p.at, p.doing])]);
    if (canvas.osyKey === key) return;
    canvas.osyKey = key;
    const land = window.osyScene.view(canvas, { id, biome, scale });
    if (!land) { canvas.osyKey = ''; return; }
    canvas.osyLife = null; living.delete(canvas); const [back, b] = fine.sheet(land.w, land.h, canvas.osyD), crowd = []; b.drawImage(canvas, 0, 0);
    for (const [i, person] of people.entries()) {
      let img; try { img = await window.osySkin.load(person.skin); } catch { continue; }
      if (canvas.osyKey !== key) return;
      const x = Math.round(land.w * person.at);
      crowd.push({ model: window.osyMini.model(img, person.slim), x, y: Math.min(land.groundAt(x - 6), land.groundAt(x + 6)), doing: person.doing, dir: person.dir ?? (person.at > .5 ? -1 : 1), seed: i * 3 });
    }
    enliven(canvas, { land: back, sky: land.sky, people: crowd });
  }
  async function mini(canvas, url, slim) {
    const img = await window.osySkin.load(url);
    if (!canvas.osyD) fine.stage(canvas, canvas.width, canvas.height, 2);
    enliven(canvas, { shelf: true, people: [{ model: window.osyMini.model(img, slim), x: canvas.osyW / 2, y: canvas.osyH - 1, doing: 'idle', dir: 1, seed: url.length % 11 }] });
  }
  window.osyPixels = { icon, raster, html, cursor, postcard, mini };
})();