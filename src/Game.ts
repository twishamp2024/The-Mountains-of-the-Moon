import * as THREE from 'three';
import { DAY_SECONDS, QUALITY, SAVE_VERSION } from './core/config';
import { clamp, dist2, lerp, smooth, wrapAngle } from './core/math';
import { Input } from './core/input';
import { keyLabel, loadSettings } from './core/settings';
import { AudioEngine, type Mood } from './audio/Audio';
import { CameraRig } from './entities/CameraRig';
import { Player } from './entities/Player';
import type { Animal, AnimalHost, Sense } from './entities/Animal';
import { shared } from './gen/materials';
import { REGIONS, regionById } from './regions';
import type { RegionDef } from './regions/types';
import { Aborted, Story } from './story/Story';
import { PAPERS } from './story/papers';
import { Explored } from './systems/Explore';
import { Interact } from './systems/Interact';
import { Inventory, ITEMS, type ItemId } from './systems/items';
import { SaveStore, type Entry, type SaveData, type Slot } from './systems/Save';
import { Survival } from './systems/Survival';
import { Weapon } from './systems/Weapon';
import { Wild } from './systems/Wild';
import { danger, makeFire, nightVisitor, openCamp } from './systems/Camp';
import type { Fire } from './world/Fire';
import { Sky } from './world/Sky';
import { Weather } from './world/Weather';
import { World } from './world/World';
import { WorldClock } from './world/WorldClock';
import type { WaterBody } from './world/types';
import { CONSTELLATIONS } from './world/stars';
import { Hud } from './ui/Hud';
import { Menus } from './ui/Menus';
import { buildTitle, titleCamera } from './story/title';

type State = 'title' | 'loading' | 'play' | 'menu' | 'dead' | 'end';
interface Region { def: RegionDef; seen: Explored }

/** Owns every system and runs them in a fixed order each frame. */
export class Game {
  readonly settings = loadSettings();
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene();
  readonly clock = new WorldClock(); readonly sky = new Sky(); readonly weather = new Weather();
  readonly player = new Player(); readonly camera = new CameraRig(); readonly vitals = new Survival(); readonly bag = new Inventory();
  readonly audio = new AudioEngine(this.settings); readonly input: Input; readonly hud: Hud; readonly menus: Menus; readonly saves = new SaveStore();
  readonly interact = new Interact(this); readonly weapon = new Weapon(this); readonly papers = PAPERS;
  story = new Story(this); world: World | null = null; wild: Wild | null = null; region: Region | null = null;
  state: State = 'title'; flags: Record<string, number | string | boolean> = {}; journal: Entry[] = []; found = new Set<string>(); taken = new Set<string>(); private explored: Record<string, string> = {};
  objectiveText = ''; objectiveHint = ''; beat = ''; skip = false; asleep = false; torch = false; glass = false; mood: Mood | null = null; played = 0;
  private lamp = new THREE.SpotLight('#fff0cc', 0, 46, 0.46, 0.65, 1.3); private lampTo = new THREE.Object3D();
  private last = 0; private time = 0; private autosave = 60; private lookT = 0; private slowT = 0; private gen = 0; private noise = 0; private titleScene: THREE.Object3D | null = null; private thinkT = 0; private needSave = false;
  /** Set by tests: never grab the mouse or pause when the window loses focus. */
  quiet = false;
  /** Real milliseconds spent in recent frames, for tests. */
  frameMs: number[] = [];

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.input = new Input(canvas, this.settings); this.hud = new Hud(ui); this.menus = new Menus(this, ui);
    this.scene.fog = this.sky.fog; this.scene.add(this.sky.group, this.weather.group, this.camera.cam, this.weapon.light, this.lamp, this.lampTo); this.lamp.target = this.lampTo;
    this.wire(); this.applySettings(); addEventListener('resize', () => this.resize()); this.resize();
  }
  private wire() {
    const { player: p, vitals: v, audio: a, input: i } = this;
    p.onStep = (s, l) => { a.step(s, l); this.noise = Math.max(this.noise, l); }; p.onSplash = () => a.play('splash');
    p.onLand = (drop) => { a.step('rock', 1); if (drop > 3.4) { const d = (drop - 3.4) * 11; v.damage(d, 'A fall'); this.hud.hurt(0.8); a.play('hurt'); if (drop > 5.5) { v.give('leg', 14); this.think('My leg. I landed badly.'); } } };
    v.onDeath = (c) => this.collapse(c); v.onWarn = (t) => this.think(t);
    this.bag.onChange = (id, n) => { if (n > 0 && this.state === 'play') { this.hud.toast(`${ITEMS[id].name}${n > 1 ? ` × ${n}` : ''}`); a.play('pick'); } };
    this.weather.onLightning = (d) => { if (!this.world || this.weather.sheltered && this.world.ceiling) return; this.sky.flash.color.set('#cdd9ff'); this.sky.flash.k = 1.4; setTimeout(() => { if (this.sky.flash.k < 2) this.sky.flash.k = 0; }, 130); a.play('thunder', { v: clamp(1.2 - d / 2600, 0.25, 1), delay: d / 340 }); };
    i.onLockLost = () => { if (!this.quiet && this.state === 'play' && !this.hud.choosing) this.pause(); };
    i.onKey = (code) => { a.start(); this.hud.key(code); if (code === 'Enter') this.skip = true; if (code === 'Escape') { if (this.state === 'play') this.pause(); else if (this.menus.open) this.menus.escape(); } else if (this.state === 'menu' && this.menus.page && (code === this.settings.keys.inventory && this.menus.page === 'bag' || code === this.settings.keys.journal && this.menus.page === 'journal' || code === this.settings.keys.map && this.menus.page === 'map')) this.resume(); };
    this.renderer.domElement.addEventListener('mousedown', () => { a.start(); this.skip = true; });
    this.hud.onChoice = (open) => { if (open) i.unlock(); else { i.clear(); if (this.state === 'play') i.lock(); } i.enabled = !open && this.state === 'play'; };
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.quiet && this.state === 'play' && !this.story.auto) { this.save('auto'); this.pause(); } });
    addEventListener('pagehide', () => { if (this.canSave) this.save('auto'); });
  }
  applySettings() { const q = QUALITY[this.settings.quality]; this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio)); this.sky.setShadow(q.shadow); this.camera.fov = this.settings.fov; this.camera.bob = this.settings.headBob; this.audio.volumes(); this.world?.scatter.force(); this.resize(); }
  private resize() { const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.cam.aspect = w / Math.max(1, h); this.camera.cam.updateProjectionMatrix(); }

  // ---- starting, loading and saving
  toTitle(save = true) { if (save && this.canSave) this.save('auto'); this.unload(); this.state = 'title'; this.hud.clear(); this.hud.show(false); this.hud.fade(0, 0.6); this.input.enabled = false; this.input.unlock(); this.audio.suspend(false); this.audio.mood = 'wonder'; this.clock.t = 22.4; this.clock.moonAge = 11; this.weather.forced = 'clear'; this.weather.snap(this.clock); this.sky.latitude = 1; this.sky.fogBase = 0.0011; this.sky.dark = 0; this.titleScene = buildTitle(); this.scene.add(this.titleScene); this.camera.shot = null; this.menus.title(); }
  newGame() {
    this.flags = {}; this.journal = []; this.found.clear(); this.taken.clear(); this.explored = {}; this.played = 0; this.clock.t = 0; Object.assign(this.vitals, new Survival(), { onDeath: this.vitals.onDeath, onWarn: this.vitals.onWarn });
    this.bag.load({ items: { canteen: 1, book: 1, photo: 1, biscuit: 3, matches: 12, glass: 1, bedroll: 1 }, water: 6, clean: true, loaded: 0, charge: 1 });
    void this.enter(REGIONS[0].id);
  }
  /** Builds a region and starts its story, from the beginning or from a save. */
  async enter(id: string, from?: SaveData) {
    const def = regionById(id); this.unload(); const gen = this.gen; this.state = 'loading'; this.input.enabled = false; this.hud.clear(); this.setObjective(''); this.hud.show(false); this.hud.fade(0, 0);
    const bar = this.menus.loading(def.name, def.intro); await frame();
    const w = new World(def.land, def.waters, def.climate, def.lights ?? 3), q = QUALITY[this.settings.quality];
    await w.terrain.build((k) => bar(k * 0.8), q.view); if (def.roof) await w.addRoof(def.roof); if (gen !== this.gen) { w.dispose(); return; }
    this.world = w; this.wild = new Wild(w); this.region = { def, seen: new Explored(def.land.size[0], def.land.size[1], this.explored[id]) }; this.story = new Story(this);
    bar(0.85); await frame(); if (gen !== this.gen) return; def.build({ w, wild: this.wild, g: this }); bar(0.95); await frame(); if (gen !== this.gen) return;
    this.scene.add(w.group); w.group.add(this.player.rig.group);
    this.sky.setTint(def.climate.sky); this.sky.latitude = def.climate.latitude; this.sky.fogBase = def.climate.fog; this.sky.dark = def.dark ? 1 : 0; this.sky.flash.k = 0; this.weather.table = def.climate.weather; this.weather.forced = null; this.weather.canopy = 0; this.mood = null; this.torch = this.glass = false; this.asleep = false; this.player.hold = 'none'; this.player.pose = null; this.player.locked = this.player.carried = false; this.camera.shot = null; this.weapon.targets = [];
    if (from) { this.clock.t = from.clock.t; this.clock.moonAge = from.clock.moonAge; this.player.teleport(from.player.x, from.player.z, from.player.yaw + Math.PI, w, from.player.y + 0.2); this.camera.third = from.player.third; from.fires?.forEach(([x, z, f]) => w.addFire(x, z, f)); }
    else { const s = def.start; if (Math.abs(this.clock.hour - s.hour) > 0.1) this.clock.skipTo(s.hour); if (s.moonAge !== undefined) this.clock.moonAge = s.moonAge; this.player.teleport(s.x, s.z, s.heading, w); }
    this.weather.snap(this.clock); this.camera.snap(); if (w.scatter.grass) w.scatter.grass.avoid = w.shelters; w.scatter.force(); this.clock.rate = 1; this.clock.paused = false;
    this.tick(0.016, false); this.renderer.compile(this.scene, this.camera.cam); bar(1); await frame(); if (gen !== this.gen) return;
    this.menus.close(); this.state = 'play'; this.hud.show(true); this.input.clear(); this.input.enabled = true; if (!this.story.auto) this.input.lock(); this.audio.suspend(false);
    void this.tell(def, Math.max(0, from ? def.beats.findIndex((b) => b.id === from.beat) : 0));
  }
  /** Runs the story of a region, one beat after another, then moves on. */
  private async tell(def: RegionDef, at: number) {
    const s = this.story;
    try {
      for (let i = at; i < def.beats.length; i++) { this.beat = def.beats[i].id; await s.until(() => !s.scene && this.vitals.health > 0); this.save('auto'); await def.beats[i].run(s); if (s.scene) s.unstage(); }
      if (def.next) { this.explored[def.id] = this.region!.seen.data(); await this.enterNext(def.next, s.auto); }
    } catch (e) { if (!(e instanceof Aborted)) { console.error('Story beat failed:', this.beat, e); throw e; } }
  }
  private async enterNext(id: string, auto: boolean) { if (id === 'end') { this.finish(); return; } if (!REGIONS.some((r) => r.id === id)) { await this.story.card('To be continued', ['The road south has not been built yet.']); this.toTitle(false); return; } const p = this.enter(id); this.story.auto = auto; await p; }
  finish() { this.unload(); this.state = 'end'; this.saves.remove('auto'); this.hud.show(false); this.hud.fade(0, 1); this.input.enabled = false; this.input.unlock(); this.audio.mood = 'wonder'; this.menus.credits(() => this.toTitle(false)); }
  private unload() { this.gen++; this.titleScene?.removeFromParent(); this.titleScene = null; this.story.dispose(); this.player.rig.group.removeFromParent(); this.wild?.dispose(); this.world?.dispose(); this.world = null; this.wild = null; this.region = null; this.menus.close(); this.weather.sheltered = false; }

  get canSave() { return (this.state === 'play' || this.state === 'menu') && !!this.region && !this.story.scene && !this.asleep && this.vitals.health > 0; }
  snapshot(): SaveData {
    const p = this.player, r = this.region!; return { version: SAVE_VERSION, at: Date.now(), region: r.def.id, beat: this.beat, chapter: `${r.def.chapter}: ${r.def.beats.find((b) => b.id === this.beat)?.title ?? r.def.name}`, clock: { t: this.clock.t, moonAge: this.clock.moonAge }, player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, third: this.camera.third },
      vitals: this.vitals.data(), bag: this.bag.data(), flags: { ...this.flags }, journal: this.journal.slice(), found: [...this.found], seen: { ...this.explored, [r.def.id]: r.seen.data() }, taken: [...this.taken], played: Math.round(this.played), fires: this.world!.fires.filter((f) => !f.endless && f.lit).map((f) => [f.x, f.z, f.fuel]) };
  }
  save(slot: Slot) { if (!this.canSave) return false; const ok = this.saves.write(slot, this.snapshot()); this.autosave = 60; if (!ok && slot === 'auto' && !this.needSave) { this.needSave = true; this.hud.toast('The browser is not storing saves. Progress will be lost when this page closes.', 'Cannot save', 9000); } return ok; }
  loadSlot(slot: Slot) { const d = this.saves.read(slot); if (!d) { this.hud.toast('That save could not be read.'); return; } this.restore(d); }
  restore(d: SaveData) { this.flags = { ...d.flags }; this.journal = d.journal.slice(); this.found = new Set(d.found); this.taken = new Set(d.taken); this.explored = { ...d.seen }; this.played = d.played; this.vitals.load(d.vitals); if (this.vitals.health <= 0) this.vitals.revive(); this.bag.load(d.bag); void this.enter(d.region, d); }
  collapse(cause: string) { if (this.state !== 'play') return; this.state = 'dead'; this.input.enabled = false; this.input.unlock(); this.audio.play('thud'); this.audio.mood = 'grief'; this.player.pose = 'lie'; const text = cause === 'Thirst' || cause === 'Heat stroke' ? 'The horizon tilts and goes white. Somebody far away is calling your name in Bengali.' : cause === 'Cold' ? 'The shivering stops. It would be easy to sleep now.' : 'Your knees go. The ground is warmer than you expected.'; setTimeout(() => { if (this.state === 'dead') this.menus.collapse(cause, text, () => { const d = this.saves.read('auto'); if (d) { const v = new Survival(); v.load(d.vitals); v.revive(); d.vitals = v.data(); d.bag.water = Math.max(d.bag.water, 3); this.restore(d); } else this.toTitle(false); }); }, 1700); }

  // ---- menus
  openMenu(show: () => void) { if (this.state !== 'play' && this.state !== 'menu') return; this.state = 'menu'; this.clock.paused = true; this.input.enabled = false; this.input.clear(); this.input.unlock(); this.audio.suspend(this.menus.page === 'pause'); show(); }
  pause() { this.openMenu(() => this.menus.pause()); this.audio.suspend(true); }
  resume() { this.menus.close(); if (this.state !== 'menu') return; this.state = 'play'; this.clock.paused = false; this.input.clear(); this.input.enabled = !this.hud.choosing; if (!this.hud.choosing) this.input.lock(); this.audio.suspend(false); }

  // ---- things the player does
  think(text: string) { if (this.thinkT > 0 || this.story.auto) return; this.thinkT = 3; this.hud.toast(text, '', 4600); }
  setObjective(text: string, hint = '') { this.objectiveText = text; this.objectiveHint = hint; this.hud.setGoal(text, hint); }
  write(text: string) { this.journal.push({ day: this.clock.day, hour: this.clock.hour, text, region: this.region!.def.name }); this.hud.toast(`Press ${keyLabel(this.settings.keys.journal)} to read it.`, 'Written in the notebook', 2600); }
  dayLabel() { return `day ${this.clock.day + 1}, ${this.clock.part().toLowerCase()}`; }
  companions() { return [...this.story.people.values()].some((n) => dist2(n.x, n.z, this.player.pos.x, this.player.pos.z) < 16 && n.pose !== 'lie'); }
  useItem(id: ItemId) {
    const d = ITEMS[id], v = this.vitals; if (!this.bag.has(id)) return;
    if (d.kind === 'food') { this.bag.take(id); v.eat(d.food ?? 0, d.water ?? 0, d.rest ?? 0); this.audio.play('eat'); if (d.risk && Math.random() < d.risk) { v.give('poison', 8); this.think('That did not agree with me.'); } }
    else if (id === 'bandage') { if (v.has('wound') || v.has('leg')) { this.bag.take(id); if (v.has('wound')) v.cure('wound'); else v.ail.leg = v.ail.leg! * 0.4; v.health = Math.min(100, v.health + 8); this.audio.play('bandage'); } else this.hud.toast('Nothing needs binding.'); }
    else if (id === 'quinine') { this.bag.take(id); if (v.has('fever')) v.ail.fever = v.ail.fever! * 0.25; this.audio.play('eat'); }
  }
  drink() { if (this.bag.water < 1) return; this.bag.water--; this.vitals.eat(0, 22); this.audio.play('drink'); if (!this.bag.clean && Math.random() < 0.22) { this.vitals.give('poison', 9); this.think('That water was bad.'); } }
  drinkFrom(b: WaterBody) { this.vitals.eat(0, 45); this.audio.play('drink'); if (!b.safe && Math.random() < 0.3) { this.vitals.give('poison', 9); this.think('That water was bad.'); } }
  fillFrom(b: WaterBody) { if (!this.bag.waterMax) return this.drinkFrom(b); this.bag.clean = b.safe && (this.bag.clean || this.bag.water < 1); this.bag.water = this.bag.waterMax; this.audio.play('splash'); this.hud.toast(b.safe ? 'Clear, good water.' : 'It looks doubtful. Better to boil it.', 'Bottle filled'); }
  async sleep(hours: number, fire: Fire | null, bed: boolean) {
    const p = this.player, c = this.clock, w = this.world!; this.asleep = true; p.locked = true; p.hold = 'none'; this.torch = false; p.pose = bed ? 'lie' : 'sit'; this.hud.timeFlies(true); if (bed) this.hud.fade(0.72, 1.5);
    const end = c.t + hours; c.rate = (DAY_SECONDS / 24) / (bed ? 1.15 : 2.5); let mark = Math.floor(c.t), woken = false;
    try { await this.story.until(() => { if (Math.floor(c.t) !== mark) { mark = Math.floor(c.t); const k = danger(this, fire ?? w.fireNear(p.pos.x, p.pos.z, 8)); if (c.isNight && Math.random() < k.risk && nightVisitor(this)) { woken = true; return true; } } return c.t >= end || this.vitals.health <= 0; }); } finally { c.rate = 1; this.asleep = false; p.locked = this.story.scene; p.pose = null; this.hud.timeFlies(false); this.hud.fade(0, woken ? 0.3 : 1.4); }
    if (woken) this.think('Something woke me. There is an animal close by.'); else if (bed) this.save('auto');
  }

  // ---- the frame
  start() { this.toTitle(false); const loop = (t: number) => { requestAnimationFrame(loop); const dt = Math.min(0.06, (t - this.last) / 1000 || 0.016); this.last = t; const a = performance.now(); this.tick(dt, true); this.frameMs.push(performance.now() - a); if (this.frameMs.length > 240) this.frameMs.shift(); }; requestAnimationFrame(loop); }

  tick(dt: number, draw: boolean) {
    this.time += dt; shared.time.value = this.time; const cam = this.camera.cam, px = this.renderer.getPixelRatio();
    if (this.state === 'title' || this.state === 'end') { this.camera.hands.visible = false; if (this.titleScene) { this.renderer.toneMappingExposure = 2.6; titleCamera(cam, this.time); this.clock.paused = true; this.weather.update(dt, this.clock); this.sky.setView(cam); this.sky.update(this.clock, this.weather, cam.position, _o.set(0, 0, 0), this.time, px); } this.audio.update(dt, { ...SILENT, wind: 0.5 }); if (draw) this.renderer.render(this.scene, cam); this.input.endFrame(); return; }
    if (!this.world || (this.state === 'loading' && draw)) return;
    if (this.state !== 'menu') this.simulate(dt);
    if (draw) this.renderer.render(this.scene, cam);
    this.input.endFrame();
  }
  private simulate(dt: number) {
    const { player: p, vitals: v, input: i, clock: c, camera, settings: s } = this, w = this.world!, live = this.state === 'play', def = this.region!.def;
    const hours = c.update(dt); this.played += dt; this.thinkT -= dt; this.weather.sheltered = w.sheltered(p.pos.x, p.pos.z); this.weather.update(dt, c);

    // Keys
    if (live && !this.asleep) {
      const k = 0.0021 * s.sensitivity / camera.zoom; p.yaw = wrapAngle(p.yaw - i.dx * k); p.pitch = clamp(p.pitch - i.dy * k * (s.invertY ? -1 : 1), -1.35, 1.35);
      if (i.pressed('camera')) camera.toggle();
      if (i.pressed('torch')) { if (!this.bag.has('torch')) this.think('I have no torch.'); else { this.torch = !this.torch; if (this.torch && this.bag.charge <= 0 && !this.newCell()) this.torch = false; if (this.torch) p.hold = 'torch'; else if (p.hold === 'torch') p.hold = 'none'; this.audio.play('click'); } }
      this.glass = i.held('glass') && this.bag.has('glass') && p.mode === 'walk' && !p.pose;
      if (!this.story.scene) { if (i.pressed('inventory')) this.openMenu(() => this.menus.bag(() => this.resume())); else if (i.pressed('journal')) this.openMenu(() => this.menus.journal(() => this.resume())); else if (i.pressed('map')) this.openMenu(() => this.menus.map(() => this.resume())); else if (i.pressed('camp')) this.campKey(); }
    } else this.glass = false;
    this.hud.setGlass(this.glass && camera.zoom > 2.5);

    // Movement
    const wish = { x: (i.held('right') ? 1 : 0) - (i.held('left') ? 1 : 0), z: (i.held('back') ? 1 : 0) - (i.held('forward') ? 1 : 0), sprint: i.held('sprint'), walk: i.held('walk') || p.hold === 'aim' || this.glass, crouch: i.held('crouch'), jump: i.pressed('jump'), jumpHeld: i.held('jump') };
    p.update(dt, live ? wish : { ...wish, x: 0, z: 0, jump: false }, w, { speed: v.speed, sprint: v.canSprint && p.hold !== 'aim', climb: v.canClimb, limp: v.limp });
    p.animate(dt, this.time, v.limp); if (live && !this.asleep) this.weapon.update(dt);

    // The body and the world around it
    const fire = w.fireNear(p.pos.x, p.pos.z, 9), fk = fire ? fire.strength * smooth(9, 2, dist2(p.pos.x, p.pos.z, fire.x, fire.z)) : 0, roof = this.weather.sheltered, shade = roof || w.colliders.shade(p.pos.x, p.pos.z, p.pos.y), air = this.air(p.pos.y);
    v.mercy = this.story.scene || !!this.flags.mercy;
    v.update(dt, hours, { air, sun: shade ? 0 : c.daylight * Math.max(0, c.sunHeight) * (1 - this.weather.cloud * 0.8), rain: roof ? 0 : this.weather.rain, wind: roof ? 0 : this.weather.wind, fire: fk, shelter: roof, water: p.depth, effort: clamp(p.speed / 6), sprinting: p.sprinting, climbing: p.mode === 'climb' && p.speed > 0.1, swimming: p.mode === 'swim', asleep: this.asleep && p.pose === 'lie', resting: this.asleep || !!p.pose, used: def.climate.used });
    this.noise = Math.max(0, this.noise - dt * 1.4); const night = c.isNight || this.sky.dark > 0.6;
    const sense: Sense = { x: p.pos.x, y: p.pos.y, z: p.pos.z, noise: this.noise, crouching: p.crouching, inWater: p.depth > 0.5, light: Math.max(this.torch ? 0.42 : 0, fk > 0.15 ? 1 : 0), facing: p.yaw + Math.PI, speed: p.speed, safe: !!this.flags.safe || this.state === 'dead', weak: v.weakness };
    const host: AnimalHost = { world: w, hour: c.hour, night, calm: this.story.scene || !!this.flags.calm || this.asleep, voice: (k, x, y, z, l) => this.audio.voice(k, x, y, z, l), bite: (a, d) => this.bitten(a, d) };
    this.wild!.update(dt, hours, this.time, host, sense);
    for (const n of this.story.people.values()) n.update(dt, this.time, w, p.pos.x, p.pos.z, p.speed); for (const n of this.story.snakes) n.update(dt, this.time, w);
    w.update(dt, hours, this.time, p.pos);
    camera.update(dt, p, w, i.wheel); shared.player.value.copy(p.pos);
    if (live) { this.interact.update(dt); this.story.update(dt); }
    if (!this.world) return; // the story may have left this region

    // Light
    if (this.torch) { this.bag.charge -= hours / 7; if (this.bag.charge <= 0 && !this.newCell()) { this.torch = false; if (p.hold === 'torch') p.hold = 'none'; this.think('The torch is dead.'); } if (p.hold === 'none' && p.mode === 'walk' && !p.pose) p.hold = 'torch'; }
    const f = p.forward; this.lamp.intensity = this.torch ? lerp(18, 72, clamp(this.bag.charge * 5)) * (1 + this.sky.dark * 1.2) * lerp(1, 0.3, c.daylight * (1 - this.sky.dark)) * (this.bag.charge < 0.06 ? 0.6 + 0.4 * Math.sin(this.time * 31) : 1) : 0; this.lamp.color.set('#fff0cc').lerp(_red, smooth(0.3, 0.05, this.bag.charge)); this.lamp.position.set(p.pos.x + f.x * 0.3 + f.z * -0.18, p.pos.y + (p.crouching ? 0.85 : 1.3), p.pos.z + f.z * 0.3 + f.x * 0.18); this.lampTo.position.copy(this.lamp.position).addScaledVector(f, 9);
    const q = QUALITY[s.quality], cp = camera.cam.position; this.sky.setView(camera.cam); this.sky.lineAlpha += ((this.glass && night ? 1 : 0) - this.sky.lineAlpha) * Math.min(1, dt * 3); this.sky.update(c, this.weather, cp, p.pos, this.time, this.renderer.getPixelRatio());
    w.terrain.update(camera.cam); w.scatter.update(p.pos.x, p.pos.z, q.scatter, q.grass, this.camera.cam); this.renderer.toneMappingExposure = lerp(1.25, 1, c.daylight * (1 - this.sky.dark));

    // Sound
    const wt = w.nearWater(p.pos.x, p.pos.z, 9) ? (w.nearWater(p.pos.x, p.pos.z, 3) ? 1 : 0.45) : 0, threat = this.wild!.threat(p.pos.x, p.pos.z), day = c.daylight; cp && this.audio.listener(cp.x, cp.y, cp.z, f.x, f.z);
    this.audio.mood = this.state === 'dead' ? 'grief' : this.mood ?? (threat && threat.d < 34 && threat.a.sp.nature !== 'giant' ? 'dread' : def.mood(c.hour));
    this.audio.update(dt, { wind: this.weather.wind * (roof ? 0.3 : 1), rain: this.weather.rain * (roof ? 0.5 : 1), night: 1 - day, insects: (1 - day) * def.sound.insects * (1 - this.weather.rain), birds: day * def.sound.birds * (1 - this.weather.rain * 0.8), water: wt, fire: fk, cave: roof && w.ceiling ? this.sky.dark : 0, heart: clamp((threat && threat.a.state !== 'circle' ? smooth(26, 5, threat.d) : 0) + smooth(26, 8, v.health)), heat: day * def.sound.heat * clamp((air - 25) / 10) });

    // Slower checks
    if ((this.slowT -= dt) < 0) { this.slowT = 0.5; this.survey(); if (live && (this.autosave -= 0.5) < 0) this.save('auto'); }
    if (this.glass) this.observe(dt); else this.lookT = 0;
    const rifle = p.hold === 'rifle' || p.hold === 'aim'; let cmp: number | null = null; if (this.bag.has('compass')) { cmp = ((-p.yaw * 180) / Math.PI + 360) % 360; if (this.lostNeedle) cmp = (cmp + Math.sin(this.time * 0.35) * 120 + Math.sin(this.time * 1.3) * 25 + this.time * 14 + 720) % 360; }
    this.hud.update(dt, v, { time: this.bag.has('book') ? c.label() : '', part: c.part(), temp: v.felt, compass: cmp, gear: rifle ? `${this.bag.loaded} loaded, ${this.bag.count('cartridge')} more` : this.torch ? `Torch ${Math.ceil(this.bag.charge * 100)}%${this.bag.has('battery') ? ` + ${this.bag.count('battery')}` : ''}` : '', aim: p.hold === 'aim', scene: this.story.scene });
  }
  /** The compass wanders here, so no position can be marked either. */
  get lostNeedle() { return this.region?.def.marker === false || !!this.flags.needle; }
  /** Air temperature: coldest before dawn, hottest mid-afternoon, colder with height. */
  air(y: number) { const a = this.region!.def.climate, k = (Math.cos(((this.clock.hour - 14.5) / 24) * Math.PI * 2) + 1) / 2; return a.min + (a.max - a.min) * k - Math.max(0, y - (this.region!.def.base ?? 0)) * 0.045 - this.weather.rain * 4 - this.weather.cloud * 2 * k; }
  private newCell() { if (!this.bag.take('battery')) return false; this.bag.charge = 1; return true; }
  private campKey() { const p = this.player, fire = this.world!.fires.find((f) => !f.endless && dist2(f.x, f.z, p.pos.x, p.pos.z) < 3.5); if (fire) openCamp(this, fire); else if (this.world!.fireNear(p.pos.x, p.pos.z, 6) || (this.bag.has('bedroll') && !this.bag.has('wood', 2))) openCamp(this, null); else makeFire(this); }
  bitten(a: Animal, d: number) { const p = this.player, dx = p.pos.x - a.x, dz = p.pos.z - a.z, l = Math.hypot(dx, dz) || 1; p.vel.x += (dx / l) * 6; p.vel.z += (dz / l) * 6; this.vitals.damage(d, `${/^[AEIOU]/.test(a.sp.name) ? 'An' : 'A'} ${a.sp.name.toLowerCase()}`); if (Math.random() < 0.55) this.vitals.give('wound', 12); this.hud.hurt(1); this.camera.shake = 1; this.audio.play('hurt'); this.audio.voice('snarl', a.x, a.y + 1, a.z, 1); }
  /** Reveals the map and names places as the player reaches them. */
  private survey() {
    const p = this.player.pos, r = this.region!, w = this.world!; r.seen.reveal(p.x, p.z, w.ceiling ? 16 : clamp(58 + (p.y - (r.def.base ?? 0)) * 1.5, 58, 150));
    for (const k of w.places) { const id = r.def.id + '.' + k.id; if (!this.found.has(id) && dist2(p.x, p.z, k.x, k.z) < k.r) { this.found.add(id); this.hud.toast(k.name, k.secret ? 'A hidden place' : 'Discovered', 5200); this.audio.play('find'); if (k.note) this.journal.push({ day: this.clock.day, hour: this.clock.hour, text: k.note, region: r.def.name }); } }
  }
  /** Watching through the field glass teaches Shankar about animals and stars. */
  private observe(dt: number) {
    const d = this.camera.cam.getWorldDirection(_o), p = this.player.pos, star = this.sky.constellationAt(d); let seen = star ? 'star.' + star.name : '', name = star?.name ?? '';
    if (!star) for (const a of this.wild!.animals) { const dx = a.x - p.x, dz = a.z - p.z, l = Math.hypot(dx, dz); if (l < 190 && a.state !== 'dead' && a.kind !== 'creature' && (dx * d.x + dz * d.z) / l > 0.992 * Math.hypot(d.x, d.z)) { seen = 'life.' + a.sp.name; name = a.sp.name; break; } }
    if (!seen || this.found.has(seen)) { this.lookT = 0; return; } if ((this.lookT += dt) > 1.6) { this.found.add(seen); this.lookT = 0; this.hud.toast(name, star ? 'A constellation I know' : 'Noted in the field book'); this.audio.play('find'); }
  }
  notes(): [string, string[]][] { const r = this.region, out: [string, string[]][] = [], get = (k: string) => [...this.found].filter((f) => f.startsWith(k)).map((f) => f.slice(k.length)); if (r) { const pl = this.world!.places.filter((p) => this.found.has(r.def.id + '.' + p.id)); if (pl.length) out.push([`Places in ${r.def.name}, ${pl.length} of ${this.world!.places.length}`, pl.map((p) => p.name)]); } const a = get('life.'), st = get('star.'); if (a.length) out.push(['Animals I have watched', [a.join(', ').replace(/^./, (c) => c.toUpperCase()) + '.']]); if (st.length) out.push(['Stars', st.map((n) => { const k = CONSTELLATIONS.find((q) => q.name === n); return k ? `${k.name}. ${k.note}` : n; })]); return out; }
  mapMarks() { return (this.flags.marks as string | undefined)?.split('|').filter(Boolean).map((m) => { const [r, x, z, text] = m.split(','); return { r, x: +x, z: +z, text }; }).filter((m) => m.r === this.region!.def.id) ?? []; }
  /** Marks a spot on the player's own map. */
  pin(x: number, z: number, text: string) { const m = `${this.region!.def.id},${Math.round(x)},${Math.round(z)},${text}`, o = (this.flags.marks as string) ?? ''; if (!o.includes(m)) this.flags.marks = o ? o + '|' + m : m; }
  unpin() { const id = this.region!.def.id; this.flags.marks = ((this.flags.marks as string) ?? '').split('|').filter((m) => !m.startsWith(id + ',')).join('|'); }
}
const SILENT = { wind: 0, rain: 0, night: 1, insects: 0.15, birds: 0, water: 0, fire: 0, cave: 0, heart: 0, heat: 0 };
const _o = new THREE.Vector3(), _red = new THREE.Color('#ff5a26');
const frame = () => new Promise<void>((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
