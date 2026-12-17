import * as THREE from 'three';
import { clamp, dist2, headingTo, lerp, pathDist, smooth, wrapAngle } from '../core/math';
import { fbm, noise2 } from '../core/rng';
import { C, mix } from '../gen/MeshBuilder';
import * as P from '../gen/props';
import * as L from '../gen/plants';
import { Grass } from '../world/Scatter';
import { MARK, World } from '../world/World';
import { Animal } from '../entities/Animal';
import { Train } from '../entities/Train';
import type { Beat, Story } from '../story/Story';
import { backAway, cast, fishingSpot, here, nightPasses, steady } from '../story/scenes';
import type { RegionDef } from './types';
import { pad, rim, strip, channel, type Path } from './shape';
import { cache, gather, lamp, look } from './kit';

// Landmarks. North is -z.
const CAMP = [-230, 130] as const, HALT = [250, -60] as const, MARSH = [-330, -150] as const, HOLE = [10, 140] as const, KOPJE = [-30, -270] as const, SLEEVE = [-118, 24] as const, POOL = [345, 175] as const, BOMA = [130, 265] as const, TREE = [292, 70] as const, BEACON = [-268, -168] as const;
const LINE: Path = [[-470, 196], [-330, 186], [-196, 172], [-70, 96], [70, 8], [190, -64], [256, -68.3], [340, -78], [470, -120]];
const LEVEL = [9, 7, 6, 6, 5.5, 6, 6, 7, 11];
const STREAM: Path = [[470, 300], [400, 215], [345, 178], [262, 168], [180, 200], [60, 340], [20, 400]];
const DEPOT = World.local(HALT[0], HALT[1], 0, 0, 0);
const dry = (x: number, z: number) => clamp(fbm(x * 0.006, z * 0.006, 3, 9) + 0.5);

let train: Train | null = null;
const trainRef = () => train!;

export const savanna: RegionDef = {
  id: 'savanna', name: 'The Uganda Railway', chapter: 'Chapter 1',
  intro: 'March 1910. Four months ago a letter from Mombasa offered a clerk’s post on the Uganda Railway. The line is still being laid through open lion country, seventy miles from the nearest town.',
  land: {
    size: [960, 820], cell: 3,
    height(x, z) {
      let h = 6 + fbm(x * 0.0045, z * 0.0045, 4, 3) * 11 + noise2(x * 0.03, z * 0.03, 5) * 0.5;
      h += smooth(105, 8, Math.hypot(x - KOPJE[0], (z - KOPJE[1]) * 1.15)) * 21 + Math.max(0, fbm(x * 0.05, z * 0.05, 3, 12)) * smooth(80, 10, dist2(x, z, ...KOPJE)) * 9;
      h += rim(x, z, 960, 820, 0.82, 34) * (0.6 + fbm(x * 0.012, z * 0.012, 3, 21));
      h = pad(h, x, z, MARSH[0], MARSH[1], 34, 46, 1.4 + noise2(x * 0.09, z * 0.09, 7) * 1.5);
      h = pad(h, x, z, HOLE[0], HOLE[1], 10, 34, 1.2);
      h = channel(h, x, z, STREAM, 8, 17, 0.4); h = pad(h, x, z, POOL[0], POOL[1], 9, 18, -0.6);
      h = pad(h, x, z, CAMP[0], CAMP[1], 34, 34, 6); h = pad(h, x, z, BOMA[0], BOMA[1], 16, 22, 7);
      h = strip(h, x, z, LINE, LEVEL, 5, 17); h = pad(h, x, z, HALT[0], HALT[1] + 2, 15, 15, 6);
      return h;
    },
    color(x, z, h, s) {
      const d = dry(x, z); let c = mix(C('#b39a55'), C('#d3b76e'), d); c = mix(c, C('#8f9248'), smooth(0.5, 0.2, d) * 0.8);
      c = mix(c, C('#a5633c'), smooth(0.42, 0.75, s)); c = mix(c, C('#6f6a38'), smooth(3.4, 1.8, h)); c = mix(c, C('#584a30'), smooth(1.9, 0.6, h));
      const [r] = pathDist(x, z, LINE); c = mix(c, C('#b5794a'), smooth(8, 4, r)); c = mix(c, C('#b98a56'), smooth(36, 16, dist2(x, z, ...CAMP)) * 0.75); c = mix(c, C('#b98a56'), smooth(17, 8, dist2(x, z, ...HALT)) * 0.8); c = mix(c, C('#a8754a'), smooth(15, 7, dist2(x, z, ...BOMA)) * 0.8);
      return c;
    },
    surface(x, z, h, s) { if (s > 0.6) return 'rock'; if (h < 1.9) return 'mud'; return pathDist(x, z, LINE)[0] < 5 || dist2(x, z, ...CAMP) < 24 ? 'sand' : 'grass'; },
  },
  climate: { min: 14, max: 33, fog: 0.0021, latitude: -0.5, sky: { zenith: '#3f7fc0', horizon: '#e3d6b0', dusk: '#e7823f', night: '#0c1530', ground: '#b79c62' }, weather: [['clear', 6], ['haze', 2], ['cloudy', 2], ['rain', 1], ['storm', 1]] },
  waters: [
    { x: MARSH[0], z: MARSH[1], w: 150, d: 150, level: 1.65, name: 'the marsh', safe: false, color: '#5d7a5c' }, { x: HOLE[0], z: HOLE[1], w: 70, d: 70, level: 2.3, name: 'the waterhole', safe: false, color: '#7d7a55' },
    { x: 245, z: 270, w: 450, d: 300, level: 1.75, name: 'the stream', safe: true, color: '#4a8590' },
  ],
  start: { x: -186, z: 160, heading: -2.2, hour: 7.6, moonAge: 12 }, map: true,
  mood: (h) => (h > 18.5 || h < 5 ? 'none' : h < 9 || h > 16.5 ? 'wonder' : 'calm'), sound: { insects: 1, birds: 0.8, heat: 0.7 },
  build(k) {
    const { w, wild, g } = k, sc = w.scatter;
    const clear = (x: number, z: number) => pathDist(x, z, LINE)[0] > 9 && dist2(x, z, ...CAMP) > 33 && dist2(x, z, ...HALT) > 24 && dist2(x, z, ...BOMA) > 15 && dist2(x, z, ...TREE) > 7;
    const on = (x: number, z: number, h: number, s: number, c: number) => (h > 2.6 && s < 0.5 && clear(x, z) ? c : 0);
    sc.add([L.acacia(1), L.acacia(2), L.acacia(3)], { every: 19, where: (x, z, h, s) => on(x, z, h, s, 0.1 + smooth(0.05, 0.4, fbm(x * 0.011, z * 0.011, 2, 4)) * 0.55), scale: [0.75, 1.3], far: 520, seed: 1 });
    sc.add([L.baobab(4)], { every: 120, where: (x, z, h, s) => on(x, z, h, s, 0.35), scale: [0.75, 1.1], far: 620, seed: 2 });
    sc.add([L.thorn(5), L.bush(6, '#69703a', '#a5a458')], { every: 8, where: (x, z, h, s) => on(x, z, h, s, 0.16 + smooth(0, 0.5, fbm(x * 0.02, z * 0.02, 2, 8)) * 0.35), scale: [0.6, 1.3], near: 46, far: 190, solid: false, seed: 3 });
    sc.add([L.euphorbia(7)], { every: 26, where: (x, z, h, s) => on(x, z, h, s, h > 13 ? 0.5 : 0.04), scale: [0.7, 1.1], far: 340, seed: 4 });
    sc.add([L.rock(8), L.rock(9)], { every: 13, where: (x, z, h, s) => (clear(x, z) ? smooth(0.2, 0.7, s) * 0.6 + smooth(60, 20, dist2(x, z, ...KOPJE)) * 0.5 + 0.02 : 0), scale: [0.4, 1.4], near: 40, far: 240, seed: 5, tilt: 0.3 });
    sc.add([L.boulder(10)], { every: 15, where: (x, z) => smooth(62, 18, dist2(x, z, ...KOPJE)) * 0.62, scale: [0.6, 1.5], far: 620, seed: 6, tilt: 0.25, sink: 0.6 });
    sc.add([L.elephantGrass(11), L.elephantGrass(12)], { every: 3.4, where: (x, z, h) => (clear(x, z) ? smooth(0.12, 0.34, fbm(x * 0.013 + 4, z * 0.013, 2, 31)) * 0.55 + smooth(3.4, 2.2, h) * smooth(0.6, 1.4, h) * 0.6 : 0), scale: [0.65, 1.05], near: 34, far: 120, solid: false, seed: 7 });
    sc.add([L.broadleaf(13), L.palm(14)], { every: 11, where: (x, z, h) => (pathDist(x, z, STREAM)[0] < 34 && h > 2 && h < 7 ? 0.5 : 0), scale: [0.7, 1.15], far: 420, seed: 8 });
    sc.add([L.log(15), L.dead(16)], { every: 46, where: (x, z, h, s) => on(x, z, h, s, 0.22), far: 260, seed: 9 });
    sc.place(L.baobab(20), [[CAMP[0], CAMP[1], 1.25], [SLEEVE[0], SLEEVE[1], 0.95]]); sc.place(L.acacia(21), [[TREE[0], TREE[1], 1.25]]);
    sc.grass = new Grass(w.terrain, (x, z, h, s) => { if (s > 0.6 || h < 1.75 || pathDist(x, z, LINE)[0] < 4.5) return null; const c = dist2(x, z, ...CAMP), d = dry(x, z), trod = Math.min(c < 40 ? smooth(14, 38, c) : 1, smooth(7, 20, dist2(x, z, ...HALT)), smooth(6, 17, dist2(x, z, ...BOMA))); return { density: trod * (0.55 + (1 - d) * 0.45), height: (0.55 + fbm(x * 0.02, z * 0.02, 2, 6) * 0.5 + (1 - d) * 0.35) * (0.4 + trod * 0.7), color: mix(C('#9a9a4b'), C('#dcc47c'), d) }; }); w.group.add(sc.grass.mesh);

    // The construction camp: tents in a ring about a great baobab.
    for (let i = 0; i < 9; i++) { const a = 0.5 + (i / 10) * 6.283, x = CAMP[0] + Math.sin(a) * 23, z = CAMP[1] + Math.cos(a) * 23; w.place(P.tent(i + 1), x, z, a + Math.PI); w.shelters.push([x, z, 1.6]); }
    w.place(P.marquee(), CAMP[0] + 11, CAMP[1] - 7, 0.6); w.shelters.push([CAMP[0] + 11, CAMP[1] - 7, 4]);
    for (const [x, z, p] of [[-196, 158, P.crate(1)], [-194.5, 159.6, P.crate(2)], [-199, 161, P.barrel()], [-200, 159.8, P.barrel()], [-203, 157, P.sacks()], [-243, 117, P.sacks()], [-217, 117, P.barrel()]] as const) w.place(p, x, z, x);
    const camp = w.addFire(CAMP[0] + 4, CAMP[1] + 8, 0, 1.25, true); void camp; w.place({ geo: L.log(3).near, cols: [] }, CAMP[0] + 4, CAMP[1] + 10.5, 1.5); lamp(k, CAMP[0] + 11, w.y(CAMP[0] + 11, CAMP[1] - 7) + 0.8, CAMP[1] - 7, 9);
    // The halt.
    w.place(P.station(), HALT[0], HALT[1], Math.PI); w.shelters.push([HALT[0], HALT[1], 2.7]); w.place(P.stationSign(), HALT[0] + 10, HALT[1] + 1, 0); w.place(P.barrel(), HALT[0] - 4.2, HALT[1] + 1.5, 0); w.place(P.barrel(), HALT[0] - 4.2, HALT[1] + 0.6, 0); w.place(P.gate(), HALT[0] - 13, HALT[1] + 2, 0.2);
    lamp(k, HALT[0] + 1.6, w.y(...HALT) + 1.3, HALT[1] + 1.4, 8);
    for (let i = 0; i < 24; i++) { const t = (i + 0.5) / 24, n = LINE.length - 1, a = Math.floor(t * n), f = t * n - a, x = lerp(LINE[a][0], LINE[a + 1][0], f), z = lerp(LINE[a][1], LINE[a + 1][1], f) + 6.5; if (dist2(x, z, ...CAMP) > 20 && dist2(x, z, ...HALT) > 9) w.place(P.telegraph(), x, z, headingTo(LINE[a][0], LINE[a][1], LINE[a + 1][0], LINE[a + 1][1]) + Math.PI / 2); }
    train = new Train(w, LINE, 6, g.audio);
    // Lemayian's homestead.
    w.place(P.boma(14, 3), BOMA[0], BOMA[1], 2.6); for (const [a, r] of [[0.4, 7], [2, 8], [4.2, 7.5]]) { const x = BOMA[0] + Math.sin(a) * r, z = BOMA[1] + Math.cos(a) * r; w.place(P.hut(a * 3, 1.9), x, z, a + 2.4); w.shelters.push([x, z, 1.7]); } w.place(P.granary(), BOMA[0] - 1, BOMA[1] + 2); w.addFire(BOMA[0] + 2, BOMA[1] - 2, 0, 0.9, true);
    // Things to find.
    w.place(P.bones(), -70, -180, 1); w.place(P.bones(), 30, 162, 2); w.place(P.cairn(), BEACON[0], BEACON[1], 0); w.place(P.rockShelter(), KOPJE[0] + 30, KOPJE[1] + 24, 0.7); w.shelters.push([KOPJE[0] + 30, KOPJE[1] + 24, 3]);
    look(k, 'cave', KOPJE[0] + 29, KOPJE[1] + 22, 'Look at the rock wall', 'Cattle, hunters and a long-necked antelope, drawn in red earth. The paint is older than any map I know.', { write: true, radius: 3.2 });
    look(k, 'bones1', -70, -180, 'Look at the bones', 'An elephant, dead for years. The grass has grown through its ribs. No tusks: someone carried them away.', { write: true }); look(k, 'sign', HALT[0] + 10, HALT[1] + 1, 'Read the sign', 'The paint has peeled away. Only the words UGANDA RAILWAY can still be read.');
    cache(k, 'tin1', KOPJE[0] + 33, KOPJE[1] + 27, 'Open the hunter’s tin', { cartridge: 5, tea: 2, biscuit: 3 }, 'A tin left in the rock shelter on the hill. Cartridges and tea, wrapped in a newspaper from 1902.');
    cache(k, 'medbox', CAMP[0] + 8, CAMP[1] - 10, 'Open the medicine chest', { bandage: 2, quinine: 2 }); cache(k, 'stores', -201, 156, 'Open the store crate', { tin: 2, biscuit: 4, tea: 2 });
    fishingSpot(k, 'fish1', POOL[0] - 13, POOL[1] - 9, POOL[0], POOL[1]); fishingSpot(k, 'fish2', 247, 183, 250, 168);
    w.places.push({ id: 'camp', name: 'Construction camp', x: CAMP[0], z: CAMP[1], r: 30 }, { id: 'halt', name: 'The lonely halt', x: HALT[0], z: HALT[1], r: 26 }, { id: 'marsh', name: 'The marsh', x: MARSH[0], z: MARSH[1], r: 62 }, { id: 'hole', name: 'Waterhole', x: HOLE[0], z: HOLE[1], r: 40, note: 'A waterhole between the camp and the line. Every animal here knows the path to it, so I should be careful at dusk.' }, { id: 'kopje', name: 'Lookout rocks', x: KOPJE[0], z: KOPJE[1], r: 30, note: 'From the top of these rocks the railway is a thread and the camp a handful of crumbs.' }, { id: 'paint', name: 'Painted shelter', x: KOPJE[0] + 30, z: KOPJE[1] + 24, r: 8, secret: true }, { id: 'pool', name: 'Fishing pool', x: POOL[0], z: POOL[1], r: 24 }, { id: 'boma', name: 'Lemayian’s homestead', x: BOMA[0], z: BOMA[1], r: 20 }, { id: 'sleeve', name: 'The split baobab', x: SLEEVE[0], z: SLEEVE[1], r: 12 }, { id: 'elephant', name: 'Elephant bones', x: -70, z: -180, r: 10, secret: true });
    gather(k, { id: 'wood', item: 'wood', n: 60, seed: 4, label: 'Pick up firewood', geo: P.firewood().geo, area: [-430, -350, 430, 350], where: (x, z) => dist2(x, z, ...CAMP) > 24, hold: 0.25 });
    gather(k, { id: 'nearwood', item: 'wood', n: 9, seed: 6, label: 'Pick up firewood', geo: P.firewood().geo, area: [CAMP[0] - 62, CAMP[1] - 62, CAMP[0] + 62, CAMP[1] + 40], where: (x, z) => dist2(x, z, ...CAMP) > 30, hold: 0.25, days: 1 });
    gather(k, { id: 'halt-wood', item: 'wood', n: 8, seed: 8, label: 'Pick up firewood', geo: P.firewood().geo, area: [HALT[0] - 70, HALT[1] + 20, HALT[0] + 70, HALT[1] + 90], hold: 0.25, days: 1 });
    // Life.
    wild.herd('zebra', 40, 60, 9, 1); wild.herd('zebra', -60, 260, 7, 2); wild.herd('antelope', 110, 120, 10, 3); wild.herd('antelope', -140, -80, 9, 4); wild.herd('antelope', 330, -180, 7, 5); wild.herd('giraffe', 90, -150, 4, 6, 60); wild.herd('giraffe', 190, 110, 3, 7, 50); wild.herd('buffalo', -300, -80, 5, 8, 30); wild.herd('elephant', -120, -260, 4, 9, 60); wild.herd('baboon', KOPJE[0] + 45, KOPJE[1] + 60, 6, 10, 25); wild.herd('lioness', 160, -270, 2, 11, 30);
    for (const [x, z, r, a] of [[0, 0, 90, 60], [-70, -180, 30, 34], [220, 160, 60, 50]]) wild.bird('vulture', x, z, r, a); for (let i = 0; i < 5; i++) wild.bird('weaver', HOLE[0], HOLE[1], 14 + i * 4, 6 + i);
    wild.prowlers = [{ kind: 'hyena', n: [1, 3], every: 5 }, { kind: 'jackal', n: [1, 2], every: 4 }, { kind: 'lion', n: [1, 1], every: 14 }];
    // Lemayian is at home by day once the camp has moved on.
    w.updaters.push(() => { const s = g.story; if (!s.people.has('herder') && g.flags.halt && g.state === 'play') { const n = s.npc('herder', BOMA[0] + 3, BOMA[1] - 5, 2.6); void n; s.spot({ id: 'chat-herder', x: BOMA[0] + 3, z: BOMA[1] - 5, label: 'Talk to Lemayian', radius: 2.8 }, () => { const l = LORE[(Number(g.flags.lore ?? 0)) % LORE.length]; g.flags.lore = Number(g.flags.lore ?? 0) + 1; void s.say('herder', l).catch(() => {}); if (g.flags.lore === 1) g.bag.add('biltong', 2); }); } });
  },
  beats: [], next: 'south',
};
const LORE = ['You live at the iron house now? Then eat. A man alone should not also be hungry.', 'Zebra that stand in a line and stare all see the same lion. Look where they look.', 'Elephants warn you once. Their ears tell you. When the ears go flat, the warning is over.', 'The man at the iron house before you did not like to sleep on the floor. Ask him why. I was too polite.', 'The stream under the trees is good water. The round pool is for animals, and for things that eat animals.'];

// ---------------------------------------------------------------- the story
const campFolk = (s: Story) => { s.dismiss('labourer2'); here(s, 'engineer', CAMP[0] + 8.5, CAMP[1] - 3.5, -0.4).arm(); here(s, 'labourer', CAMP[0] + 1.5, CAMP[1] + 11, 2.6).stay('sit'); here(s, 'herder', CAMP[0] + 6.5, CAMP[1] + 10.5, 3.6).stay('sit'); };
const inHalt = (lx: number, lz: number): [number, number] => World.local(DEPOT[0], DEPOT[1], Math.PI, lx, lz);
const haltY = 6 + P.STATION.floor;

const beats: Beat[] = [
  { id: 'arrive', title: 'The construction camp', async run(s) {
    s.g.flags.safe = false; s.flag('calm', true); campFolk(s); here(s, 'tirumal', CAMP[0] - 2, CAMP[1] + 9.5, 1.6); const t = trainRef(); t.place(290);
    await s.fade(1, 0); await s.card('Bengal, 1909', ['The exams are over, and a clerk’s stool is waiting at the jute mill.', 'At night Shankar reads of the Mountain of the Moon, and dreams of snow above a forest of bamboo.', 'Then a neighbour’s son-in-law writes from Mombasa. The railway needs a clerk.'], 4);
    await s.fade(0, 2); t.whistle();
    await s.say('think', 'Four months ago this was a word on a map.'); s.objective('Report to the chief engineer at the mess tent', 'It is under the great baobab, south-west of the rails.');
    void t.run(40).catch(() => {}); await s.reach(CAMP[0] + 8, CAMP[1] - 3, 7);
    await s.talk('engineer'); await s.say('engineer', 'You are the new clerk. Good. Stores, pay sheets, and nobody steals the kerosene.'); await s.say('engineer', 'One more thing. I hear you like to walk. Don’t take a step out there without a gun.');
    const c = await s.choose('The engineer waits.', ['Is it lions, sir?', 'I only want to see the country.']);
    if (c === 0) await s.say('engineer', 'Lions, yes. They moved off when the hammers started. They have not gone far.'); else await s.say('engineer', 'Everyone does. Then they lose the camp behind one fold of grass, and die of thirst a mile from it.');
    await s.say('engineer', 'You’ll find a torch on the mess table. Learn where things are before dark.');
    await s.use({ id: 'torch', x: CAMP[0] + 11, z: CAMP[1] - 6.9, y: 6.82, label: 'Take the electric torch', object: new THREE.Mesh(P.torchProp().geo, new THREE.MeshLambertMaterial({ vertexColors: true })) });
    s.give('torch'); s.give('battery', 2); s.journal('I have arrived. The camp is a ring of tents around one enormous tree. Beyond it is only grass, as far as the sky.');
    s.objective('Look around, then find Tirumal by the fire', 'He comes from the south of India. He has been here a month longer than I have.');
    await s.talk('tirumal'); await s.say('tirumal', 'So you are the one who came here on purpose! Everyone else came for the wages.'); await s.say('shankar', 'And you?'); await s.say('tirumal', 'Wages. I have two small sisters. But I will tell you a secret: I like the mornings.');
  } },
  { id: 'wood', title: 'Firewood before dark', async run(s) {
    s.flag('calm', true); campFolk(s); const t = here(s, 'tirumal', CAMP[0] - 2, CAMP[1] + 9.5, 1.6); if (s.clock.hour < 14.5) s.jump(Math.max(s.clock.hour, 14.5));
    await s.say('tirumal', 'Help me with the wood. Dry branches, three bundles. We burn it all night.'); t.follow(3.5); const had = s.bag.count('wood');
    if (s.auto) s.give('wood', 3); await s.until(() => { const n = s.bag.count('wood') - had; s.g.objectiveText !== `Gather firewood (${Math.max(0, n)} of 3)` && s.objective(`Gather firewood (${Math.max(0, n)} of 3)`, 'Look under the trees outside the ring of tents.'); return n >= 3 || s.bag.count('wood') >= 8; });
    await s.say('tirumal', 'Enough. Look at the sun. We go back now, not in a minute.'); s.objective('Return to the fire with Tirumal'); await s.reach(CAMP[0] + 4, CAMP[1] + 8, 7); s.bag.take('wood', Math.min(3, s.bag.count('wood')));
    t.stay(); await t.go(CAMP[0] + 1, CAMP[1] + 6.5).catch(() => {}); t.stay('sit'); await s.timelapse(19.6, 4); s.stage([CAMP[0] + 9.5, w0(s) + 1.5, CAMP[1] + 11.5], [CAMP[0] + 2, w0(s) + 1, CAMP[1] + 7]); s.place(CAMP[0] + 4, CAMP[1] + 5.3, CAMP[0] + 4, CAMP[1] + 8); s.p.pose = 'sit';
    await s.say('tirumal', 'At home the frogs are louder than this. Here it is the silence that keeps me awake.'); await s.say('herder', 'It is not silent. Something walked past the water an hour ago, and the insects stopped for it.'); await s.say('labourer', 'Don’t talk of that at night.');
    await s.say('shankar', 'In the village I used to read about this sky. That is the Southern Cross. I had never seen it until the ship.'); await s.say('tirumal', 'Then you watch your stars, and I will watch the fire.');
    await s.fade(1, 1.5); s.unstage(); s.jump(2.2);
  } },
  { id: 'taken', title: 'The place by the fire', async run(s) {
    s.flag('calm', true); s.dismiss('tirumal'); campFolk(s); const eng = s.people.get('engineer')!; eng.put(CAMP[0] + 14, CAMP[1] - 12, 0, s.w); s.jump(2.3); s.place(CAMP[0] + 4, CAMP[1] + 5, CAMP[0] - 8, CAMP[1] + 4); s.people.get('herder')!.stay('lie'); s.people.get('labourer')!.stay('lie'); await s.fade(1, 0);
    const path: [number, number][] = [[CAMP[0] - 1, CAMP[1] + 6], [CAMP[0] + 10, CAMP[1] - 18], [-196, 92], [-168, 70], [-142, 44], [SLEEVE[0] - 4, SLEEVE[1] + 4]]; const m = s.w.marks(path, MARK.drag, 0.85), m2 = s.w.marks(path.slice(1).map(([x, z]) => [x + 0.7, z + 0.3]), MARK.paw(1.5), 0.9);
    s.w.place(P.bedroll(), CAMP[0] - 1, CAMP[1] + 6, 1.2, { solid: false }); await s.fade(0, 2.5); await s.say('think', 'Cold. The fire has burned low. Where is Tirumal?');
    await s.use({ id: 'bed', x: CAMP[0] - 1, z: CAMP[1] + 6, label: 'Look at the empty blanket' }); s.sfx.voice('lion', SLEEVE[0], 8, SLEEVE[1], 0.8); await s.say('think', 'The blanket is torn. Something heavy was pulled through the dust.');
    await s.say('shankar', 'Wake up! Wake up, all of you! Tirumal is gone!'); const h = s.people.get('herder')!; h.stay(); h.arm(); h.follow(4); s.people.get('labourer')!.stay(); await s.say('herder', 'Stay behind me. No. Beside me. Keep your light on the ground.');
    s.objective('Follow the marks in the dust', `Press ${'F'} for the torch. The trail leaves the camp on its north-east side.`); for (const [x, z] of path.slice(2)) await s.reach(x, z, 10);
    s.sfx.play('rustle', { at: [SLEEVE[0], 8, SLEEVE[1]] }); await s.use({ id: 'sleeve', x: SLEEVE[0] - 3.4, z: SLEEVE[1] + 3.4, label: 'Look under the baobab' }); s.g.mood = 'grief';
    await s.say('', 'A piece of a blue sleeve lies on the roots. There is nothing else.'); await s.say('herder', 'It carried him like a cat carries a kitten. He did not wake. Hold on to that.'); await s.say('shankar', 'He was watching the fire.'); await s.say('herder', 'This one is not afraid of fire. A lion that has eaten people has learned too much. It will come back to the same place.');
    s.journal('Tirumal was taken from beside the fire while all of us slept. We found part of his sleeve. He had two small sisters. I do not know where to write to them.'); s.g.mood = null; m.removeFromParent(); m2.removeFromParent();
    h.stay(); await nightPasses(s, 'The nights that followed', ['Bonfires burned around the camp until morning. Men walked in pairs with rifles.', 'It came from another side each time. Two more men were lost.'], 21.4);
  } },
  { id: 'roof', title: 'Something on the roof', async run(s) {
    s.flag('calm', true); campFolk(s); s.dismiss('tirumal'); s.jump(21.6); const eng = s.people.get('engineer')!; eng.put(CAMP[0] + 10, CAMP[1] - 3.4, 0, s.w); const a0 = 0.5 + (6 / 10) * 6.283, tx = CAMP[0] + Math.sin(a0) * 23, tz = CAMP[1] + Math.cos(a0) * 23; s.place(CAMP[0] + 7, CAMP[1] - 1, CAMP[0] + 8, CAMP[1] - 4);
    await s.say('engineer', 'We are short of cartridges at this table. There is a box in your tent. Quick as you can.'); s.objective('Fetch the cartridges from your tent', 'It is on the far west side of the ring, beyond the tree.');
    await s.reach(tx + (CAMP[0] - tx) * 0.34, tz + (CAMP[1] - tz) * 0.34, 4); const l = s.animal('lion', tx - 1, tz - 1, headingTo(tx, tz, CAMP[0], CAMP[1])); l.y = s.w.y(tx, tz) + 1.3; l.hold('pounce'); s.sfx.play('tear'); s.g.mood = 'dread'; await s.wait(1); s.sfx.play('tear'); await s.say('think', 'Something is on the tent. It is clawing through the canvas. I have no gun.');
    l.put(tx + (CAMP[0] - tx) * 0.12, tz + (CAMP[1] - tz) * 0.12, s.w); l.hold('stalk'); s.sfx.voice('snarl', l.x, l.y + 1, l.z, 1); s.shake(0.4);
    await backAway(s, l, () => dist2(s.p.pos.x, s.p.pos.z, eng.x, eng.z) < 9, 'The mess tent and the engineer are behind me.');
    await s.say('engineer', 'Shankar? What is it, man?'); await s.say('shankar', 'Lion, sir. On my tent.'); eng.aiming = true; eng.face(l.x, l.z); await s.wait(0.7); s.sfx.play('shot', { at: [eng.x, eng.y + 1.4, eng.z] }); void l.go(tx - 60, tz - 40, 9).then(() => s.unanimal(l)).catch(() => {}); await s.wait(1.6); eng.aiming = false; s.g.mood = null;
    await s.say('engineer', 'Missed. You walked backwards from a lion, in the dark, with nothing in your hands?'); await s.say('shankar', 'I could not think what else to do.'); await s.say('engineer', 'Nor would I. Take this. It is a Mannlicher. Don’t leave it in a tent again.');
    s.give('rifle'); s.bag.loaded = 5; s.give('cartridge', 10); s.objective('Sleep. Morning will come.', ''); s.journal('I met the lion tonight with empty hands. I kept my eyes on it and walked backwards. I was not brave. I was only very careful.');
    await nightPasses(s, 'April', ['The engineer has ridden to the next camp. Someone must check the survey beacon beside the marsh.'], 14);
  } },
  { id: 'marsh', title: 'The marsh at dusk', async run(s) {
    s.flag('calm', true); campFolk(s); s.jump(14.2); s.place(CAMP[0] + 6, CAMP[1] - 12, BEACON[0], BEACON[1]); const mule = s.animal('mule', CAMP[0] + 3, CAMP[1] - 14); mule.hold();
    let done = false; const trail = async () => { while (!done) { if (dist2(mule.x, mule.z, s.p.pos.x, s.p.pos.z) > 4) await mule.go(s.p.pos.x + 1.6, s.p.pos.z + 1.6, clamp(s.p.speed * 1.05, 1.8, 5.5)); await s.wait(0.25); } }; void trail().catch(() => {});
    await s.say('labourer', 'The mule knows the way, babu. Bring back the brass level from the beacon. Be here by dark.'); s.objective('Take the mule to the survey beacon by the marsh', 'A stone cairn, north-west of the camp. Press Q to ready the rifle.');
    await s.reach(BEACON[0] + 4, BEACON[1] + 5, 7); await s.use({ id: 'level', x: BEACON[0], z: BEACON[1] + 1.6, label: 'Take the brass level', hold: 0.8 }); await s.say('think', 'Three hundred ducks on the water, and not one of them making a sound.'); await s.timelapse(17.9, 4);
    s.objective('Return to camp before dark', 'South-east, with the marsh behind me.'); const mid = [-255, -62] as const; s.goal = { x: mid[0], z: mid[1], r: 30 }; await s.until(() => s.auto || s.p.pos.z > -108 || s.near(mid[0], mid[1], 45)); s.goal = null; s.sfx.voice('mule', mule.x, mule.y + 1, mule.z, 1); await s.say('think', 'The mule has stopped. Its ears are flat.');
    done = true; mule.hold('alert'); const a = s.p.yaw + 2.4, l = s.animal('lion', mule.x + Math.sin(a) * 24, mule.z + Math.cos(a) * 24); s.g.mood = 'dread'; s.sfx.voice('lion', l.x, l.y + 1, l.z, 1); let hits = 0; const hp = l.health; l.health = 99; l.hurt = () => { hits++; s.sfx.voice('snarl', l.x, l.y + 1, l.z, 1); };
    void l.go(mule.x, mule.z, 9.5).then(() => { mule.die(); l.hold('pounce'); s.shake(0.8); s.sfx.voice('mule', mule.x, mule.y + 1, mule.z, 1); }).catch(() => {}); s.objective('Drive the lion off', 'Hold the right mouse button to aim. Left button fires.'); if (s.p.hold === 'none') s.p.hold = 'rifle';
    let t = 0; s.flag('mercy', true); await s.until((dt) => { t += dt; return s.auto || hits > 1 || t > 34 || (s.bag.loaded === 0 && !s.bag.has('cartridge')); }); s.flag('mercy', false); l.health = hp; void l.go(MARSH[0] - 40, MARSH[1] + 70, 10).then(() => s.unanimal(l)).catch(() => {}); await s.wait(2); s.g.mood = null;
    await s.say('think', hits ? 'I hit it. I am sure I hit it. And still it went into the reeds like water.' : 'It is gone. I am still standing. The poor mule.'); s.objective('Walk back to camp', 'Keep the rifle ready.'); await s.reach(CAMP[0] + 6, CAMP[1] - 14, 16);
    s.journal('The lion took the mule from beside me near the marsh. I fired. We searched for two days and found no body. After that the killings stopped.'); s.unanimal(mule);
    await nightPasses(s, 'June', ['The rains came. Water stood between the tents, and the camp was packed onto wagons.', 'Shankar was given a post of his own: master of a small halt, thirty miles from Kisumu.', 'One room, one lamp, two trains a day.'], 15);
  } },
  { id: 'halt', title: 'The lonely halt', async run(s) {
    s.flag('halt', true); s.flag('calm', true); for (const n of ['engineer', 'labourer', 'labourer2', 'tirumal', 'herder'] as const) s.dismiss(n); s.jump(15.4); s.place(HALT[0] + 5, HALT[1] - 5, HALT[0], HALT[1] - 2); const m = here(s, 'master', HALT[0] + 1, HALT[1] - 3.6, 0.6); here(s, 'guard', HALT[0] + 5.4, HALT[1] - 5, 0.4); const t = trainRef(); t.place(STOP);
    s.objective('Speak to the old station master', 'He is waiting on the platform with his trunk packed.'); await s.talk('master'); await s.say('master', 'Here are the keys, the lamp and the ledger. The water comes by train. There is no other water. You understand?'); await s.say('shankar', 'And the staff?'); await s.say('master', 'You are the staff.');
    const c = await s.choose('He keeps looking at the skirting boards.', ['Is something wrong with the room?', 'Is there anything else I should know?']); await s.say('master', c === 0 ? 'Wrong? No. It is a good room. Keep the door shut after dark.' : 'Sleep on the cot. Always on the cot. Never go out after sunset.'); await s.say('master', 'I must go. The train will not wait.');
    void m.go(...off(8, -5), 2.2).then(() => s.dismiss('master')).catch(() => {}); await s.say('guard', 'Good luck to you, station master. If you need a thing, write it in the book. I pass every evening.'); s.dismiss('guard'); t.whistle(); void t.run(t.length - 20).then(() => t.hide()).catch(() => {}); await s.wait(5);
    await s.say('think', 'The smoke goes down behind the grass, and that is everyone.'); await s.use({ id: 'barrel', x: HALT[0] - 4.2, z: HALT[1] + 2, label: 'Fill the bottles from the barrel', hold: 0.8, keep: true }); s.bag.water = s.bag.waterMax; s.bag.clean = true;
    s.give('rod'); s.give('tin', 3); s.objective('Look inside the station', 'One room: a cot, a table and a glass door.'); await s.reach(...inHalt(0, 0), 2); await s.use({ id: 'ledger', x: inHalt(2, -1.2)[0], z: inHalt(2, -1.2)[1], y: haltY + 0.8, label: 'Sign the ledger' });
    s.journal('My own station. There is not one human being within sight in any direction. The last man’s entries stop in the middle of a week.');
  } },
  { id: 'door', title: 'The glass door', async run(s) {
    s.flag('halt', true); s.flag('calm', true); s.objective('Wait for night at the station', 'Walk about if you like. Be inside when it gets dark.'); await s.reach(...inHalt(0.3, -0.3), 2.2); if (s.clock.hour < 20.5 && s.clock.hour > 5) await s.timelapse(21.2, 5); s.place(...inHalt(0.6, -0.9), ...inHalt(0, 2.2), haltY); s.flag('safe', true);
    await s.say('', 'He writes his diary by the lamp. The glass of the door holds a small copy of the room.'); s.g.mood = 'dread'; const [lx, lz] = inHalt(0, 3), l = s.animal('lion', lx, lz, headingTo(lx, lz, ...DEPOT)); l.y = haltY - 0.05; l.hold('stand'); l.face = [...DEPOT]; await s.wait(1.2);
    await s.say('think', 'That is not my reflection.'); s.objective('Bolt the door. Do not hurry.'); s.sfx.voice('snort', lx, haltY + 1, lz, 1);
    await s.use({ id: 'bolt', x: inHalt(0.3, 1.75)[0], z: inHalt(0.3, 1.75)[1], y: haltY + 1, label: 'Slide the bolt', hold: 2.2, radius: 1.9 }); s.sfx.play('bolt'); await s.wait(1.5); s.sfx.voice('lion', lx, haltY + 1, lz, 0.7); await s.wait(3.4);
    await s.say('', 'For a long time they look at each other. Then the lion turns its head, as if it had remembered something, and goes down the platform steps.'); void l.go(HALT[0] + 30, HALT[1] - 40, 1.4).then(() => s.unanimal(l)).catch(() => {}); await s.wait(2); s.g.mood = null;
    s.journal('A lion stood at my glass door tonight and watched me write. If it had leaned on the pane, the pane would have broken. It did not know that. I did.'); s.flag('safe', false);
    await nightPasses(s, 'Three weeks', ['Two trains a day. The guard will not say why nobody stays at this post.', 'One night Shankar wakes for no reason at all.'], 1.4);
  } },
  { id: 'mamba', title: 'Until the clock strikes three', async run(s) {
    s.flag('halt', true); s.flag('calm', true); s.flag('safe', true); s.jump(1.6); s.bag.charge = Math.max(s.bag.charge, 0.6); if (!s.bag.has('torch')) s.give('torch'); s.p.hold = 'none'; s.place(...inHalt(-1.3, -0.4), ...inHalt(1.4, -1), haltY);
    await s.say('think', 'Something moved. Not outside. In here.'); s.objective('Turn on the torch', 'Press F. Move slowly.'); if (s.auto) s.g.torch = true; await s.until(() => s.g.torch); const [sx, sz] = inHalt(1.15, -0.9), n = s.snake('mamba', sx, haltY, sz, headingTo(sx, sz, ...inHalt(-1.3, -0.4))); n.wantRaise = 1; s.sfx.voice('hiss', sx, haltY + 0.8, sz, 1); s.g.mood = 'dread';
    s.p.locked = true; await s.say('think', 'A black mamba, raised as high as my chest. The light holds it. If the light moves, it will strike.'); s.objective('Keep the light on the snake', 'Hold still, and follow its head with the beam until help or morning comes.');
    let t = 0, nerve = 1, warned = 0; const c = s.clock; c.rate = (3 - c.hour) * 60 / 42;
    if (!s.auto) await s.until((dt) => { t += dt; const k = Math.min(1, t / 40); n.x = sx + Math.sin(t * 0.7) * 0.35 * (0.4 + k); n.z = sz + Math.sin(t * 0.43 + 1) * 0.45 * (0.4 + k); n.sway = Math.sin(t * 1.3) * 0.3; n.heading = headingTo(n.x, n.z, s.p.pos.x, s.p.pos.z); const f = s.p.forward, dx = n.x - s.p.pos.x, dy = n.y + 0.75 - s.p.pos.y - 1.5, dz = n.z - s.p.pos.z, q = Math.hypot(dx, dy, dz), hd = Math.abs(wrapAngle(headingTo(s.p.pos.x, s.p.pos.z, n.x, n.z) - s.p.yaw - Math.PI)), on = s.g.torch && hd < 0.2 && Math.abs(dy / q - f.y) < 0.4; nerve = clamp(nerve + (on ? dt * 0.35 : -dt * 0.42)); if (nerve < 0.5 && (warned -= dt) < 0) { warned = 2; s.sfx.voice('hiss', n.x, n.y + 0.8, n.z, 1); s.shake(0.15); } if (nerve <= 0) { nerve = 0.8; n.strike = 1; s.sfx.voice('hiss', n.x, n.y, n.z, 1); s.g.hud.hurt(0.8); s.shake(0.6); s.v.damage(12, 'A snake'); s.g.think('It struck the bed frame. Keep the light steady!'); } return c.hour >= 2.99 && c.hour < 12; });
    c.rate = 1; for (let i = 0; i < 3; i++) { s.sfx.play('chime'); await s.wait(1.1); } n.wantRaise = 0; n.sway = 0; await s.say('', 'The clock strikes three. At the sound the snake lowers itself, turns, and pours away through a hole beneath the wall.'); n.crawl(...inHalt(0.2, -2), 1.3); await s.wait(1.6); n.gone = true; s.p.locked = false; s.g.mood = null;
    await s.say('think', 'My hand will not open. I have to loosen each finger from the torch.'); s.journal('From half past one until three I held a black mamba still with the beam of a torch. If the battery had died, so would I.'); s.flag('safe', false); await nightPasses(s, 'Morning', [], 7);
  } },
  { id: 'holes', title: 'What the guard knew', async run(s) {
    s.flag('halt', true); s.flag('calm', true); const t = trainRef(); s.jump(8); if (s.near(...HALT, 8)) s.place(HALT[0] + 1, HALT[1] - 3.4, HALT[0] + 6, HALT[1] - 12); t.place(STOP - 130); t.whistle(); void t.run(STOP).catch(() => {}); s.objective('Meet the morning train', 'Wait on the platform.'); await s.until(() => s.auto || t.target === null); const g = here(s, 'guard', HALT[0] + 4, HALT[1] - 4.2, 2); await s.talk('guard');
    await s.say('shankar', 'There was a mamba in my room. You knew.'); await s.say('guard', 'Two masters before you died in that bed. Snakebite, both. The Gujarati gentleman could not bear to tell you. He asked me, and I could not either.'); await s.say('guard', 'I am ashamed of it. The ground under the house is full of them. Take this: carbolic acid. They hate the smell.');
    s.give('carbolic', 3); t.whistle(); s.dismiss('guard'); void g; void t.run(t.length - 20).then(() => t.hide()).catch(() => {}); let n = 0; const spots: [number, number][] = [[-1.7, -3.1], [1.6, -3.1], [-3.4, 0.6], [3.4, 0.6], [0.2, -1.6]], txt = () => s.objective(`Stop the holes and pour the acid (${n} of 5)`, 'Four around the outside walls, one in the room.'); txt();
    spots.forEach(([x, z], i) => { const [wx, wz] = inHalt(x, z); s.spot({ id: 'hole' + i, x: wx, z: wz, y: i === 4 ? haltY + 0.3 : undefined, label: 'Stop the hole', hold: 1, radius: 1.8 }, () => { n++; s.sfx.play('splash'); s.w.removeItem('hole' + i); txt(); }); });
    if (s.auto) { n = 5; spots.forEach((_, i) => s.w.removeItem('hole' + i)); } await s.until(() => n >= 5); s.bag.take('carbolic', Math.min(3, s.bag.count('carbolic'))); await s.say('think', 'The whole house smells like a hospital. It is the best smell in Africa.'); s.journal('I filled every hole and poured carbolic acid around the walls. I slept on the cot, but I slept.');
  } },
  { id: 'pool', title: 'The fishing pool', async run(s) {
    s.flag('halt', true); s.flag('calm', false); if (s.clock.hour > 15 || s.clock.hour < 6) await nightPasses(s, 'The long afternoons', ['When no train is due, there is a stream to the south with deep water and catfish.'], 9); if (!s.bag.has('rod')) s.give('rod'); s.objective('Go fishing at the deep pool', 'Follow the line of green trees south-east of the station.'); await s.reach(POOL[0] - 13, POOL[1] - 9, 11);
    await s.say('think', 'Shade, clear water and a breeze. I could write to my mother that I am living like a king.'); s.objective('Catch a fish', 'Stand on the bank and cast the line. The water is good for a swim as well.'); const had = s.bag.count('rawfish'); if (s.auto) s.give('rawfish'); await s.until(() => s.bag.count('rawfish') > had);
    s.journal('Swam in the pool and caught a catfish. There were two sets of tracks in the mud when I arrived. I washed quickly.'); s.objective('Walk back to the station', 'The shortest way passes a lone acacia.'); const a = s.npc('alvarez', TREE[0] + 1.8, TREE[1] + 1, 2); a.stay('lie'); a.lookAtPlayer = false; await s.reach(TREE[0], TREE[1], 17); await s.say('think', 'Is that a bundle of clothes under the tree? No. It moved.');
    s.objective('See who is under the acacia'); await s.use({ id: 'man', x: TREE[0] + 1.8, z: TREE[1] + 1, label: 'Kneel beside the man' }); await s.say('alvarez', 'Water.');
  } },
  { id: 'found', title: 'The man under the acacia', async run(s) {
    s.flag('halt', true); s.flag('calm', true); const a = here(s, 'alvarez', TREE[0] + 1.8, TREE[1] + 1, 2); a.stay('lie'); a.lookAtPlayer = false; if (s.bag.water < 1) { s.bag.water = 2; } s.objective('Give him water', 'Small sips. He has had none for days.');
    await s.use({ id: 'sip', x: a.x, z: a.z, label: 'Give him water', hold: 1.6 }); s.bag.water = Math.max(0, s.bag.water - 2); s.sfx.play('drink'); await s.say('alvarez', 'You are… not a dream. They do not bring cups.'); await s.say('shankar', 'There is a station close by. Put your arm over my shoulder.');
    a.stay('stand'); a.follow(1.3); s.flag('slow', true); s.objective('Help him to the station', 'North, along the slope. He cannot go fast.'); await s.reach(HALT[0], HALT[1] - 3, 9); a.put(...inHalt(-2.05, -1), Math.PI, s.w, haltY + 0.5); a.stay('lie'); await nurse(s); s.flag('slow', false);
  } },
  { id: 'tale', title: 'A fire ten miles wide', async run(s) {
    s.flag('halt', true); s.flag('calm', true); s.jump(18.3); const a = s.npc('alvarez', HALT[0] - 2.4, HALT[1] - 3.6, 2.6); a.lookAtPlayer = true; s.place(HALT[0] - 0.4, HALT[1] - 4.4, HALT[0] - 2.4, HALT[1] - 3.6); s.objective('Sit with Alvarez on the platform'); await s.talk('alvarez'); a.stay('sit'); s.stage([HALT[0] + 2.4, haltY + 1.1, HALT[1] - 6.4], [HALT[0] - 2, haltY + 0.6, HALT[1] - 3.6]); s.p.pose = 'sit';
    for (const [who, text] of TALE) await s.say(who, text); await s.fade(1, 1.2); s.unstage(); s.give('compass'); s.give('map'); await s.card('He stayed two weeks', ['Every evening there was another piece of the story. Every morning the station looked smaller.'], 3); s.jump(8); s.place(HALT[0] + 1, HALT[1] - 4.4, HALT[0] - 2.4, HALT[1] - 3.6); a.stay(); a.put(HALT[0] - 2.4, HALT[1] - 3.8, 1.2, s.w); await s.fade(0, 1.5);
    await s.talk('alvarez'); await s.say('alvarez', 'I am well enough to walk. I thank you for my life. I will not waste it on a chair.'); const c = await s.choose('The evening train will stop here.', ['Take me with you.', 'You should not go back there alone.']); await s.say('alvarez', c === 0 ? 'It is not a picnic, my boy. One of us did not come home last time.' : 'No. Alone, I would die there. I am old enough to say it.'); await s.say('alvarez', 'But a man who can stare down a mamba until the clock strikes might see the Richtersveld and live. Very well. Pack.');
    s.journal('I have sent my resignation to Mombasa. Diego Alvarez says the Richtersveld is eight weeks’ walk from the end of the last road. I have never been so happy or so frightened.'); s.objective('Pack for the journey, then board the evening train', 'Fill your bottles at the barrel. Say goodbye to Lemayian, south-west of here, if you like.');
    a.arm(); const t = trainRef(); t.place(STOP); a.put(HALT[0] + 7, HALT[1] - 4.8, 0, s.w); a.stay(); await s.use({ id: 'board', x: HALT[0] + 8.4, z: HALT[1] - 5.6, label: 'Board the train with Alvarez', hold: 1, radius: 3.4 }); t.whistle(); await s.fade(1, 1.4); s.dismiss('alvarez');
  } },
];
/** Where the engine stops so that the coach stands at the platform. */
const STOP = (() => { let d = 0, best = 0, bd = Infinity; for (let i = 1; i < LINE.length; i++) { const [ax, az] = LINE[i - 1], [bx, bz] = LINE[i], l = Math.hypot(bx - ax, bz - az); for (let q = 0; q < l; q += 1) { const e = dist2(ax + ((bx - ax) * q) / l, az + ((bz - az) * q) / l, HALT[0], HALT[1]); if (e < bd) { bd = e; best = d + q; } } d += l; } return best + 22; })();
const off = (x: number, z: number): [number, number] => [HALT[0] + x, HALT[1] + z];
const w0 = (s: Story) => s.w.y(CAMP[0] + 4, CAMP[1] + 8);
/** Nursing Alvarez: three small tasks through one night. */
async function nurse(s: Story) {
  if (s.clock.hour < 19) await s.timelapse(20, 4); const [bx, bz] = inHalt(-1.1, -1); s.objective('Nurse him through the night', 'Quinine, water, and a cold cloth when the fever climbs.'); let n = 0;
  for (const [label, line, hour] of [['Give him quinine', 'Jim… don’t drink from that stream. Jim!', 22], ['Cool his forehead', 'Three toes. I told them. Three. Nobody wrote it down.', 1], ['Lift his head and give him water', 'Who are you? You have kept the lamp burning.', 4.4]] as const) {
    await s.use({ id: 'nurse' + n, x: bx, z: bz, y: haltY + 0.5, label, hold: 1.2 }); if (n === 0 && s.bag.has('quinine')) s.bag.take('quinine'); s.sfx.play(n === 2 ? 'drink' : 'bandage'); await steady(s, 'Keep your hand steady:', { hits: 2, width: 0.26, speed: 0.7 }); await s.say('alvarez', line); n++; await s.timelapse(hour, 3);
  }
  await s.say('shankar', 'My name is Shankar. Sleep. The fever has broken.'); await s.say('alvarez', 'Diego Alvarez. Prospector. You might have left an old man under a tree.'); await s.say('shankar', 'No. I could not have.'); s.journal('A Portuguese prospector, red-bearded and half dead of thirst. He is called Diego Alvarez. All night he talked to someone named Jim.'); await nightPasses(s, 'A week later', ['He can sit on the platform in the evenings, and he has begun to talk.'], 18.2);
}
const TALE: [ 'alvarez' | 'shankar' | '', string][] = [
  ['alvarez', 'You want to know who Jim was. Jim Carter. English. Older than me, and I never saw a man less afraid.'], ['alvarez', 'We were looking for silver in the south. A village headman’s daughter was sick, and we had medicine. In thanks he put a stone in my palm.'],
  ['alvarez', 'A diamond. Uncut, as big as a hen’s egg. His people had it from the mountains of the Richtersveld.'], ['shankar', 'And he told you where?'], ['alvarez', 'He told us not to go. He said something lives there, and guards it. The Bunyip. We laughed. I have had many years to regret that laugh.'],
  ['alvarez', 'We found a stream with yellow stones in it. Jim drank, and was sick for days. There was poison in that clear water. While he lay ill I climbed, and I saw the place where the stones came from. I was certain.'],
  ['alvarez', 'That night Jim took his rifle and went out to look at a noise. I heard one shot. When I reached him… the claws had opened him. He said it was Satan himself. Then he said nothing.'], ['shankar', 'What was it?'],
  ['alvarez', 'I never saw. I saw the track. Three toes, and too large for anything in a book.'], ['', 'The lamp hisses. Far away, the rails tick as they cool.'], ['alvarez', 'I do not want to be rich, you understand. I am sixty-two. I want to have finished it.'],
];
savanna.beats = beats;
void Animal; void cast;
