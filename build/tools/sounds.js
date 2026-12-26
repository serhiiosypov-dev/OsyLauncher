const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const from = process.argv[2], out = path.join(__dirname, '..', '..', 'renderer', 'sounds'), RATE = 44100, LOUD = .22;
const DIR = { I: 'impact/x/Audio/', U: 'interface/x/Audio/', R: '80-CC0-RPG-SFX_0/x/', C: '80-CC0-creature-SFX_0/x/', F: 'sfx_breaking_and_falling/x/bfh1_', W: 'water-splash-slime-sfx/x/', B: '25-CC0-bang-sfx/x/', Z: 'zombies/x/zombies/zombie-', D: 'dog/x/Dog/', M: 'Meow/', T: 'rain-thunder/', P: 'freesound/x/' };
const s = (file, o = {}) => ({ file, at: 0, v: 1, rate: 1, ...o }), n3 = i => String(i % 5).padStart(3, '0'), n2 = i => String(i).padStart(2, '0');
const S = {}, many = (name, count, make) => { for (let i = 0; i < count; i++) S[name + (i + 1)] = make(i); };

const GRASS = [396014, 396013, 396012, 390760, 488074];
many('dig/grass', 5, i => [s('P:' + GRASS[i], { hp: 90 })]); many('step/grass', 5, i => [s('P:' + GRASS[i], { hp: 90, len: .3, shape: 'out' })]);
S['dig/soil'] = [s('P:651292')]; S['step/soil'] = [s('P:651292', { len: .26, shape: 'out' })];
many('dig/snow', 4, i => [s(`I:footstep_snow_${n3(i + 1)}`, { rate: .85, lp: 5000 }), s(`I:impactSoft_medium_${n3(i)}`, { v: .3 })]);
many('step/snow', 4, i => [s(`I:footstep_snow_${n3(i)}`, { lp: 6000 })]);
many('dig/stone', 2, i => [s('P:' + [431019, 158466][i])]);
many('step/stone', 5, i => [s(`I:footstep_concrete_${n3(i)}`), s(`I:impactGeneric_light_${n3(i + 1)}`, { v: .3 })]);
many('dig/wood', 4, i => [s(`I:impactWood_medium_${n3(i)}`, { rate: .9 }), s(`I:impactPlank_medium_${n3(i)}`, { v: .5, at: .012 })]); S['dig/wood5'] = [s('P:319228')]; S['dig/wood6'] = [s('P:364691')];
many('step/wood', 5, i => [s(`I:footstep_wood_${n3(i)}`, { v: .8 }), s(`I:impactWood_light_${n3(i)}`, { v: .6 })]);
many('step/cloth', 4, i => [s(`I:footstep_carpet_${n3(i)}`, { rate: .8, lp: 3500 })]);
many('random/glass', 3, i => [s(`I:impactGlass_medium_${n3(i)}`), s(`F:glass_breaking_${n2([1, 2, 5][i])}`, { v: .75 })]);
S['random/pop'] = [s('U:drop_003', { rate: 1.05 })]; S['random/orb'] = [s('U:glass_002', { rate: 1.1 }), s('U:glass_001', { at: .055, rate: 1.35, v: .7 })];
many('random/click', 3, i => [s('P:' + [268108, 342200, 467951][i])]); S['random/wood_click'] = [s('I:impactWood_light_000', { rate: 1.4 }), s('U:tick_001', { v: .3 })];
S['random/eat1'] = [s('P:521253', { from: .05, len: .36, shape: 'cut' })]; S['random/eat2'] = [s('P:348112')]; S['random/burp'] = [s('C:burp_01', { rate: .92 })];
S['random/break'] = [s('F:wood_breaking_03'), s('I:impactWood_light_002', { v: .6 })]; S['random/fizz'] = [s('noise', { len: .9, hp: 2500, shape: 'out' })]; S['random/creeperfuse'] = [s('noise', { len: 1.5, hp: 3200, shape: 'in' })];
S['random/bow'] = [s('P:384919', { from: 0, len: .4, shape: 'cut' })]; S['random/draw'] = [s('P:443817', { hp: 80, from: .06, len: .88, shape: 'cut' })]; S['random/throw'] = [s('U:pluck_002', { rate: .42 }), s('U:scratch_001', { rate: .8, v: .25, lp: 4000 })]; S['random/bowhit'] = [s('P:384919', { from: .69, len: .3, shape: 'cut' })];
many('random/splash', 2, i => [s(`W:splash_${n2([4, 7][i])}`, { lp: 6500 })]); S['random/anvil_land'] = [s('I:impactMetal_heavy_002', { rate: .8 }), s('I:impactPlate_heavy_002', { v: .5 })];
many('damage/hit', 3, i => [s(`I:impactPunch_medium_${n3(i)}`, { rate: 1.1 }), s(`C:hurt_${n2([3, 5, 4][i])}`, { v: .35, rate: .95 })]);
S['damage/fallsmall'] = [s('I:impactPunch_medium_002'), s('I:footstep_grass_001', { v: .5 })]; S['damage/fallbig'] = [s('I:impactPunch_heavy_000'), s('I:impactPlank_medium_001', { v: .5, at: .015 })]; S['random/timber'] = [s('F:wood_falling_01', { rate: .75 }), s('I:impactPunch_heavy_002', { at: .5, v: .9 })];
S['block/chest/open'] = [s('R:lock_01', { lp: 5000 }), s('I:impactPlank_medium_002', { at: .16, rate: .75, v: .7 })]; S['block/chest/close'] = [s('I:impactPlank_medium_003', { rate: .85 }), s('R:lock_02', { at: .06, v: .4, lp: 5000 })]; S['block/wooden_door/open'] = [s('R:lock_02', { lp: 5000, v: .7 }), s('F:wood_hit_02', { at: .05 })];
many('random/explode', 2, i => [s('P:' + [244345, 431174][i])]);
S['fire/fire'] = [s('R:spell_fire_03'), s('R:spell_fire_04', { at: .4, v: .6 })]; S['fire/ignite'] = [s('R:spell_fire_06')];
many('fireworks/blast', 2, i => [s(`B:fw_${n2([1, 6][i])}`, { rate: .8, echo: true }), s('I:impactSoft_heavy_001', { v: .6, rate: .8 })]); S['fireworks/twinkle1'] = [s('B:fw_02', { hp: 1500 })];
many('ambient/weather/thunder', 2, i => [s('T:rain-thunder', { from: 21.4, len: 6, rate: [.8, .62][i], lp: [900, 650][i] })]); many('ambient/weather/rain', 2, i => [s('W:loop_rain', { from: [0, 3.2][i], len: 3.6, lp: 7000, shape: 'soft' })]);
many('ambient/cave/cave', 3, i => [s(['C:monster_04', 'C:monster_06', 'R:creature_roar_03'][i], { rate: [.9, .5, .42][i], lp: 700, echo: true }), s('noise', { len: 2.6, lp: 260, v: .4, shape: 'soft' })]);
many('mob/wolf/bark', 2, i => [s('P:' + [100032, 813120][i])]); S['mob/cat/meow'] = [s('P:412017', { hp: 90 })]; S['mob/cat/purr'] = [s('P:553375', { from: .3, len: 3, shape: 'soft' })]; S['mob/pig/say'] = [s('P:442907')];
many('mob/zombie/say', 3, i => [s('P:' + [516704, 163447, 442817][i])]); S['mob/zombie/hurt'] = [s('P:163447')]; S['mob/zombie/death'] = [s('P:442817', { rate: .8 })];
const bones = (i, list) => list.map((f, k) => s(f, { at: k * .055 + (i * 7 % 3) * .006 * k, rate: 1.05 + ((i + k) % 3) * .14, v: .9 - k * .1 }));
many('mob/skeleton/say', 3, i => bones(i, [['R:wood_03', 'R:wood_05', 'R:item_wood_02', 'R:wood_03'], ['R:wood_05', 'R:wood_03', 'R:wood_02', 'R:wood_05', 'R:item_wood_02'], ['R:item_wood_01', 'R:wood_05', 'R:wood_03']][i])); many('mob/skeleton/hurt', 3, i => [s(`I:impactWood_light_${n3(i)}`, { rate: 1.3 }), ...bones(i, ['R:wood_05', 'R:wood_03'])]); S['mob/skeleton/death'] = [...bones(1, ['R:wood_03', 'R:wood_05', 'R:item_wood_02', 'R:wood_02', 'R:wood_03', 'R:wood_05']), s('F:wood_falling_02', { at: .1, v: .5 })];
many('mob/slime/small', 4, i => [s(`W:slime_${n2([4, 15, 16, 10][i])}`, { lp: 5000 })]); many('mob/slime/attack', 2, i => [s('W:splash_10', { v: .7 }), s(`W:slime_${n2([13, 9][i])}`, { lp: 5000 })]); many('mob/slime/big', 2, i => [s(`W:slime_${n2([9, 15][i])}`, { rate: .75, lp: 4500 }), s('W:splash_09', { v: .5, rate: .8 })]);
many('mob/spider/say', 2, i => [s(`C:bug_${n2([2, 4][i])}`, { rate: .72, lp: 6000 })]); many('mob/spider/hurt', 2, i => [s(`C:bug_${n2([3, 4][i])}`, { rate: .85, lp: 6500 }), s('I:impactPunch_medium_001', { v: .5 })]); S['mob/spider/death'] = [s('C:spit_02', { rate: .7, lp: 5000 })];
S['ui/launch'] = [s('U:maximize_006', { rate: .6 }), s('U:maximize_008', { at: .3, rate: .75, v: .8 })];

const find = f => { const p = path.join(from, DIR[f[0]] + f.slice(2)); return ['.ogg', '.wav', '.mp3'].map(e => p + e).find(q => fs.existsSync(q)) || (() => { throw new Error('нет записи ' + f); })(); };
const ff = args => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 28 }); if (r.status) throw new Error(String(r.stderr)); return r.stdout; };
function level(file, pre = []) { const b = ff([...pre, '-i', file, '-ac', '1', '-ar', '44100', '-f', 'f32le', '-']), d = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))), n = 882; let top = 0, peak = 0; for (let i = 0; i < d.length; i += n) { let q = 0, k = 0; for (; k < n && i + k < d.length; k++) { q += d[i + k] ** 2; peak = Math.max(peak, Math.abs(d[i + k])); } top = Math.max(top, Math.sqrt(q / n)); } return [top || 1, peak || 1]; }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'osy-snd-')); let size = 0;
for (const [name, layers] of Object.entries(S)) {
  const inputs = [], chains = [];
  layers.forEach((l, i) => {
    const noise = l.file === 'noise', own = l.file.startsWith('P:'), cut = [...(l.from !== undefined ? ['-ss', String(l.from)] : []), ...(l.len ? ['-t', String(l.len)] : [])]; let gain = LOUD * l.v;
    if (noise) inputs.push('-f', 'lavfi', '-i', `anoisesrc=d=${l.len}:c=pink:r=${RATE}:seed=${i + 7}:a=0.6`); else { const f = find(l.file); gain /= level(f, cut)[0]; inputs.push(...cut, '-i', f); }
    const long = l.len ? l.len / l.rate : 0, fade = { out: `,afade=t=out:st=0.05:d=${long - .05}`, in: `,afade=t=in:d=${long * .7},afade=t=out:st=${long - .08}:d=0.08`, cut: `,afade=t=out:st=${long - .08}:d=0.08`, soft: `,afade=t=in:d=0.5,afade=t=out:st=${long - .6}:d=0.6` }[l.shape] || '';
    chains.push(`[${i}]aformat=channel_layouts=mono,aresample=${RATE}${own ? `,volume=${gain}` : ''}${noise || l.shape ? '' : `,silenceremove=start_periods=1:start_threshold=-40dB${own ? ':detection=peak' : ''}`},asetrate=${Math.round(RATE * l.rate)},aresample=${RATE},volume=${own ? 1 : gain}${l.hp ? `,highpass=f=${l.hp}` : ''}${l.lp ? `,lowpass=f=${l.lp}` : ''}${fade}${l.echo ? ',aecho=0.8:0.6:70|160|290:0.35|0.22|0.12' : ''},adelay=${Math.round(l.at * 1000)}[a${i}]`);
  });
  const raw = path.join(tmp, 'x.wav'), file = path.join(out, name + '.ogg'); fs.mkdirSync(path.dirname(file), { recursive: true });
  ff([...inputs, '-filter_complex', chains.join(';') + ';' + layers.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${layers.length}:normalize=0[m]`, '-map', '[m]', raw]);
  const own = layers.every(l => l.file.startsWith('P:')), [top, peak] = level(raw), g = Math.min(LOUD / top, .95 / peak);
  ff(['-i', raw, '-af', `volume=${g},areverse,silenceremove=start_periods=1:start_threshold=${own ? '-46dB:detection=peak' : '-50dB'},afade=t=in:d=${own ? 0.005 : 0.012},areverse`, '-map_metadata', '-1', '-ac', '1', '-c:a', 'libvorbis', '-q:a', '3', file]); size += fs.statSync(file).size;
}
const sweep = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) { sweep(f); if (!fs.readdirSync(f).length) fs.rmdirSync(f); } else if (f.endsWith('.ogg') && !S[path.relative(out, f).replace(/\\/g, '/').slice(0, -4)]) fs.unlinkSync(f); } }; sweep(out);
fs.rmSync(tmp, { recursive: true, force: true }); console.log('собрано', Object.keys(S).length, 'звуков,', Math.round(size / 1024), 'КБ');
