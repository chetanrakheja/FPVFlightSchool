import './offline/start';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/b612-mono/400.css';
import '@fontsource/b612-mono/700.css';
import './ui/style.css';
import './ui/language.css';
import { Quaternion, Vector3 } from 'three';
import { missing, t as tr } from './lang';
import { Sound } from './audio';
import { Input, type Action } from './input/manager';
import { ACTIVITIES, ACTIVITY_MODULES } from './lessons/activities';
import { LESSONS, lessonGates, MODULES } from './lessons/curriculum';
import { Cover, Trolley, type Inspect, type Search } from './lessons/jobs';
import { LessonRunner, type RunnerEvent } from './lessons/runner';
import { bestKey, canChoose, modeFor } from './lessons/acro';
import { noHabits, Watcher } from './progress/coach';
import { adviceCard } from './ui/advice';
import type { Lesson, Look, StickHint } from './lessons/types';
import { speak, type Hands } from './lessons/words';
import { trick, TrickCounter } from './race/tricks';
import { JOIN } from './friends/code';
import { FriendFlight, lineUp } from './friends/flight';
import { places } from './friends/room';
import type { Plan } from './friends/wire';
import { CupFlight, droneFor, firstRound, type Cup, type Rival } from './race/cup';
import { CupView } from './ui/cup';
import { LapPilot } from './race/autopilot';
import { builtIn, builtIns, courseMap, suits, type Course } from './race/course';
import { MARK } from './race/share';
import { FreeFlight, type FreeEvent } from './race/free';
import { dropGhosts, ghostAt, loadGhost } from './race/ghost';
import { bestLap, countDay, countTrick, today, recordLap, recordTricks, seconds } from './race/records';
import { GhostDrone } from './render/ghost';
import { MissionView } from './render/mission';
import { View, type ViewMode } from './render/scene';
import { droneMode } from './sim/fleet';
import { Drone, DRONES, holdThrottle, liftThrottle, STEP, type FlightMode } from './sim/drone';
import { MODELS } from './sim/models';
import { getMap, MAP_IDS, type MapId } from './sim/maps';
import { DemoPilot } from './sim/pilot';
import { RATE_PRESETS } from './sim/rates';
import { FOOT, headingVec, type MapDef, type V3 } from './sim/world';
import { CROSS, save, store, type Free, type Cross } from './store';
import { ControllerPage } from './ui/controller';
import { asIs, h, rich, starRow, setText, remade } from './ui/dom';
import { langButton, langField, langOffer, startLang } from './ui/language';
import { FriendsPages } from './ui/friends';
import { Mates } from './ui/mates';
import { startOffline } from './offline/page';
import { offlineFields } from './ui/offline';
import { FlyBar } from './ui/flybar';
import { tiltPad } from './ui/tiltpad';
import { Hud, sideBox, type HudState } from './ui/hud';
import { dailyJob, jobDay } from './ui/job-day';
import { deliveries, drops } from './progress/log';
import { badgeNotice, logCard, logLink, logPage, restoreLog } from './ui/log';
import { lapMessage } from './ui/medals';
import { RacePages } from './ui/race';
import { MissionPages } from './ui/missions';
import { isOwn } from './lessons/own/mission';
import { MISSION } from './lessons/own/share';
import { tricksPage } from './ui/tricks';
import { rulesPage } from './ui/rules';
import { MODES } from './modes';
import { Replay } from './ui/replay';
import type { ModeFlight, ModeHost, ModeView, Order, Play } from './modes/types';
import { ModeBar } from './ui/modebar';
import { Noise } from './ui/noise';
import { TrafficView } from './render/traffic';
import { WeatherView } from './render/weather';
import { Traffic } from './sim/traffic';
import { WEATHER, type Weather } from './sim/weather';
import { homeFlight } from './lessons/home';

await startLang();

type Tab = 'lessons' | 'jobs' | 'modes' | 'race' | 'free' | 'controller' | 'settings' | 'rules';
type Session =
  | { kind: 'menu'; runner: LessonRunner; pilot: DemoPilot }
  | { kind: 'lesson'; lesson: Lesson; day?: string; runner: LessonRunner; demo: DemoPilot | null; /** Set when somebody ordered this flight. */ order?: Order; /** The pilot has flown it, not only watched. */ flown?: boolean }
  | { kind: 'free'; fly: FreeFlight; again: () => void; back: () => void; /** Set when flying with friends. */ mates?: Mates; cup?: CupView; /** Set in a mode of the Challenges page. */ play?: { p: Play; view: ModeView; over: boolean } };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = $('ui');
const drone = new Drone(), input = new Input(), sound = new Sound();
const hud = new Hud($<HTMLCanvasElement>('hud'), $('osd'));
const controllerPage = new ControllerPage(input);
let view: View;
try { view = new View($<HTMLCanvasElement>('scene')); } catch (e) {
  ui.append(h('div', { class: 'panel' }, h('div', { class: 'scroll' }, h('h2', {}, '3D graphics are switched off'), h('p', {}, 'This simulator needs WebGL. Turn on hardware acceleration in your browser settings, or try Chrome, Edge or Firefox.'))));
  throw e;
}

const noise = new Noise(); const sky = new WeatherView(view), lively = new TrafficView(view.scene); $('hud').before(noise.root, sky.wet.root);
const mission = new MissionView(); view.scene.add(mission.root);
const rival = new GhostDrone(), rivalPos = new Vector3(), rivalTurn = new Quaternion(); view.scene.add(rival.root);
/** The best lap, at the same moment of the lap as the pilot is now. */
function showGhost() {
  const f = session.kind === 'free' ? session.fly : null, l = f?.laps;
  if (store.settings.ghost && f?.ghost && l && l.start !== null && ghostAt(f.ghost, l.time(drone.time), rivalPos, rivalTurn)) rival.show(rivalPos, rivalTurn, view.camera); else rival.hide();
}
let session: Session, tab: Tab = 'lessons', paused = false, camera: ViewMode = 'fpv', message = '', messageUntil = 0, clock = 0;
const touchDevice = matchMedia('(pointer: coarse)').matches;
const say = (t: string, sec = 2.5) => { message = t; messageUntil = clock + sec; };
const hands = (): Hands => ({ source: input.source, radio: !!input.map && !input.map.sprung, mode: store.settings.stickMode, armSwitch: !!input.map?.arm, releaseSwitch: !!input.map?.release, tilt: input.map?.tilt?.kind });
/** Before the first touch of a stick on a phone, speak about touch anyway. */
const reading = (t: string) => speak(t, touchDevice && !input.pad ? { ...hands(), source: 'touch' } : hands());
let habits = new Watcher(store.coach);
const flying = () => session.kind !== 'menu' && !paused;
const nextOf = (all: Lesson[]) => all.find((l) => !store.stars[l.id]) ?? all[all.length - 1];
const isJob = (l: Lesson) => ACTIVITIES.includes(l), listOf = (l: Lesson) => (isJob(l) ? ACTIVITIES : LESSONS), tabOf = (l: Lesson): Tab => (isJob(l) ? 'jobs' : 'lessons');

/* ------------------------------------------------------------------ sessions */
function applySettings() { drone.rates = structuredClone(RATE_PRESETS[store.settings.rates].rates); }

function openMenu(t: Tab = tab, draw = true) {
  if (session?.kind === 'free') session.cup?.dispose();
  if (session?.kind === 'free' && session.mates) { friends.landed(); endFriends(); }
  replay.begin(false); if (tab !== t) ui.querySelector('.scroll')?.scrollTo(0, 0);
  tab = t; paused = false; document.body.classList.remove('flying', 'crashed', 'quiz', 'carry'); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); hud.clear();
  endPlay();
  if (t === 'free') backdrop(freeMap(), store.free.time, undefined, store.free.weather); else backdrop('field');
  if (draw) renderMenu();
}

const freeMap = () => (MAP_IDS.includes(store.free.map as MapId) ? store.free.map : 'field') as MapId;
/** What the demo pilot flies behind the menu, and the map and light it needs. The scene is only built when it can be seen. */
let behind = '', drawn = '', behindTime: Free['time'] = 'day', behindSky: Weather = 'clear';
function backdrop(map: MapId, time: Free['time'] = 'day', lesson: Lesson = homeFlight(map), weather: Weather = lesson.weather ?? 'clear') {
  const key = `${lesson.id}|${map}|${time}${weather === 'clear' ? '' : `|${weather}`}`;
  if (session?.kind === 'menu' && behind === key) return;
  if (session?.kind !== 'menu') drawn = '';
  behind = key; behindTime = time; behindSky = weather; endPlay();
  drone.rates = structuredClone(RATE_PRESETS.gentle.rates); drone.disarm();
  session = { kind: 'menu', runner: new LessonRunner(lesson, drone), pilot: new DemoPilot() };
}
/** Build the scene behind the menu, just before it is drawn. */
function showBehind() {
  if (session.kind !== 'menu' || drawn === behind) return;
  const l = session.runner.lesson; drawn = behind;
  view.setWorld(getMap(l.map), behindTime, store.settings.quality); sky.set(behindSky, behindTime, store.settings.quality === 'low'); view.setLesson(l, l.map === 'race' ? getMap('race').circuit! : lessonGates(l)); mission.clear();
}
/** Watch the last crash again. Not in cups, with friends, in challenges or in demos. */
const replay: Replay = new Replay({
  drone, view, ui, world: () => (session.kind === 'free' ? session.fly.world : session.runner.world), speak: (t) => reading(t),
  hold: () => { paused = true; hud.clear(); },
  // Held in the air, the pilot gets the whole "get ready" time again, and the clock is put back to match.
  go: () => { if (session.kind === 'menu') return; paused = false; if (drone.freeze > 0) { if (session.kind === 'lesson') session.runner.time -= 2 - drone.freeze; drone.freeze = 2; } },
});
/** Offer the replay, and count the reason for the coach. */
let crashClock = 0;
function crashed() { crashClock = trafficNow()?.time ?? 0; const why = replay.crashed(input.sticks); if (why) { habits.crash(why.id, drone.mode); save(); } }
function endPlay() { if (session?.kind === 'free' && session.play) { view.scene.remove(session.play.view.root); session.play.view.dispose(); delete session.play; } }

function startLesson(lesson: Lesson, demo = false, order?: Order, flown = false) {
  friends.busy(); endPlay(); endFriends();
  applySettings();
  const runner = new LessonRunner(lesson, drone, onLesson); if (!order) drone.mode = modeFor(lesson, store.gameMode); else if (!demo) { runner.say(order.ask); runner.noticeUntil = 7; }
  session = { kind: 'lesson', lesson, day: isJob(order?.base ?? lesson) ? jobDay(order?.base ?? lesson) : undefined, runner, demo: demo ? new DemoPilot() : null, order, flown: flown || !demo };
  view.setWorld(getMap(lesson.map), lesson.time ?? 'day', store.settings.quality); sky.set(lesson.weather ?? 'clear', lesson.time ?? 'day', store.settings.quality === 'low');
  view.setLesson(lesson, lesson.map === 'race' ? getMap('race').circuit! : lessonGates(lesson));
  camera = lesson.view === 'los' ? 'los' : store.settings.view; beginFlight();
}

function startFree() {
  const f = store.free, id = freeMap();
  flyFree(getMap(id), builtIn(id), f, startFree, () => openMenu('free'), true);
}
/** A course against the clock: always by day and without wind, so that laps can be compared. */
function startCourse(c: Course, o: { drone: string; mode: FlightMode }, back: () => void) {
  flyFree(courseMap(c), c, { ...o, time: 'day', wind: 0 }, () => startCourse(c, o, back), () => { openMenu('race'); back(); });
}
function startCup(c: Cup, rivals: Rival[]) {
  const back = () => { openMenu('race', false); race.cup.open(c.course); };
  flyFree(courseMap(c.course), c.course, { drone: droneFor(c).id, mode: store.free.mode, time: 'day', wind: 0 },
    () => race.cup.start(firstRound(c.course, c.level)), back, false, undefined, { c, rivals });
}
function flyFree(map: MapDef, course: Course | null, o: Pick<Free, 'drone' | 'mode' | 'time' | 'wind'> & { weather?: Weather }, again: () => void, back: () => void, tricks = false, mates?: Mates, round?: { c: Cup; rivals: Rival[] }) {
  if (!mates) friends.busy(); endFriends(); endPlay(); applySettings();
  drone.spec = DRONES[o.drone] ?? DRONES.trainer; drone.mode = droneMode(drone.spec, o.mode); drone.batteryOn = store.settings.battery && !(mates && mates.room.plan.mode !== 'free'); drone.load = null;
  const weather = o.weather ?? 'clear', wind = o.wind + WEATHER[weather].wind; drone.wind.set(wind * 0.85, 0, wind * 0.5); drone.gust = wind * 0.25;
  const fly = round ? new CupFlight(round.c, round.rivals, drone, onFree) : mates ? new FriendFlight(map, course, drone, onFree) : new FreeFlight(map, course, drone, onFree, tricks ? new TrickCounter() : null); if (tricks) fly.traffic = new Traffic(map); fly.ghost = course && !mates && !round ? loadGhost(course.id) : null;
  session = { kind: 'free', fly, again, back, mates, cup: fly instanceof CupFlight ? new CupView(fly, view.scene, (n) => sound.beep(n)) : undefined };
  view.setWorld(map, o.time, store.settings.quality); sky.set(weather, o.time, store.settings.quality === 'low'); view.showStep(null, 0, 0, () => 0);
  camera = store.settings.view; beginFlight();
}
/** One game of the Challenges page. */
function startPlay(p: Play) {
  friends.busy(); endFriends(); endPlay(); applySettings();
  drone.spec = DRONES[p.drone] ?? DRONES.trainer; drone.mode = droneMode(drone.spec, p.mode); drone.batteryOn = !!p.battery; drone.load = null;
  drone.wind.set(p.wind * 0.85, 0, p.wind * 0.5); drone.gust = p.wind * 0.25;
  const fly = p.flight(drone, onFree), v = p.view(fly);
  fly.sound = (e) => { if (e === 'good') { sound.beep([880, 1180], 0.07); buzz(20); } if (e === 'great') { sound.beep([660, 880, 1320], 0.1); buzz(40); } if (e === 'bad') sound.beep([330, 220], 0.12); if (e === 'tick') sound.beep([780], 0.05); };
  session = { kind: 'free', fly, again: () => startPlay(p), back: () => openMenu('modes'), play: { p, view: v, over: false } };
  view.setWorld(p.map, p.time, store.settings.quality); sky.set('clear', p.time, false); view.showStep(null, 0, 0, () => 0); view.scene.add(v.root);
  camera = p.camera ?? store.settings.view; beginFlight();
}
const playing = () => (session.kind === 'free' && session.play ? (session.fly as ModeFlight) : null);
function finishPlay() {
  const f = playing(); if (!f?.result || session.kind !== 'free' || session.play!.over) return;
  const { play, again, back } = session; play!.over = true; paused = true; play!.p.done?.(f); sound.beep([660, 880, 1320], 0.12);
  showModal(h('h2', {}, f.result.title), f.result.best && h('p', {}, h('strong', {}, 'A new best score!')),
    h('ul', { class: 'checks' }, f.result.rows.map(([a, b]) => h('li', {}, h('span', {}, a), h('span', {}, b)))),
    f.result.notes && h('h3', {}, 'What cost points'), f.result.notes && h('ul', { class: 'watch' }, f.result.notes.map((n) => h('li', {}, n))),
    h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: again }, 'Play again'), h('button', { class: 'btn', onclick: back }, 'All challenges')));
}
/** With friends: nothing here is counted as a record, and the clock never waits for one pilot. */
function flyFriends(plan: Plan, o: { drone: string; mode: FlightMode }) {
  endFriends(); const room = friends.room!, back = () => { openMenu('race'); friends.back(); };
  flyFree(lineUp(plan, room.me), plan.course, { ...o, time: 'day', wind: 0 }, () => {}, back, false, new Mates(room, view.scene, (n) => sound.beep(n)));
}
function endFriends() { if (session?.kind === 'free' && session.mates) { session.mates.dispose(); delete session.mates; } }
function onFriends(e: FreeEvent, m: Mates) {
  const r = m.room, before = r.passes;
  if (e.t === 'gate' || e.t === 'lap' || (e.t === 'start' && !before)) r.pass();
  if (e.t === 'crash') { sound.crash(); buzz(120); if (r.plan.mode === 'race') say('Crash. Back to your last gate.', 2.5); if (r.plan.mode === 'tag') say('Crash. Back to the start.', 2.5); }
  if (e.t === 'far') say('Out of radio range. Taking you back.', 4);
  if (e.t === 'miss') { sound.beep([330, 220], 0.12); say(e.back ? 'That was the red side. Turn round and use the green side.' : 'Missed that gate. Go round and enter from the green side.', 3); }
  if (r.passes === before) return;
  sound.beep([880]); buzz(15);
  if (m.done) { sound.beep([660, 880, 1320], 0.12); const at = places(r.people).findIndex((p) => p.id === r.me) + 1; say(r.host && at ? `Finished! Place ${at}.` : 'Finished!', 4); } else if (e.t === 'lap') say(`Lap: ${seconds(e.time)}`, 3);
}
function onFree(e: FreeEvent) {
  if (session.kind !== 'free') return;
  if (session.mates) return onFriends(e, session.mates);
  if (session.cup) {
    if (e.t === 'crash') say('Crash. Back to your last gate.');
    if (e.t === 'lap') { say('Lap: ' + seconds(e.time)); return; }
  }
  if (e.t === 'crash') { sound.crash(); buzz(120); crashed(); }
  if (e.t === 'miss' && session.fly.laps && !session.cup) habits.missed(drone.mode);
  if (e.t === 'trick') { const first = countTrick(e.id); sound.beep(first ? [660, 880, 1320] : [880, 1180], 0.07); buzz(25); if (first) say(`First ${trick(e.id)!.name.toLowerCase()}!`, 2); }
  if (e.t === 'bank') { const best = recordTricks(e.tricks, e.score); flyBar?.result(`${e.score} points${best ? '. Best score!' : ''}`, clock); if (best && e.tricks.length > 1) sound.beep([660, 990, 1320], 0.1); }
  if (e.t === 'trick') flyBar?.badges();
  if (e.t === 'lost') flyBar?.result('Score lost', clock);
  if (e.t === 'far') say('Out of radio range. Back to the start.', 4);
  if (e.t === 'miss') { sound.beep([330, 220], 0.12); say(e.back ? 'That was the red side. Turn round and use the green side.' : 'Missed that gate. Go round and enter from the green side.', 3); }
  if (e.t === 'gate' || e.t === 'start') { sound.beep([880]); buzz(15); }
  if (e.t === 'lap') { const f = session.fly, { best, before, ghost } = recordLap(f.course!, e.time, e.ghost, f.ghost); f.ghost = ghost; if (best) sound.beep([660, 990, 1320], 0.1); const n = countDay(f.course!); say(lapMessage(f.course!, e.time, before, n), 5); flyBar?.badges(); }
}

function beginFlight() {
  // The sticks still hold what the menu's flying drone needed.
  Object.assign(input.sticks, { roll: 0, pitch: 0, yaw: 0, throttle: 0 });
  paused = false; message = ''; clock = 0; messageUntil = 0;
  mission.clear(); habits = new Watcher(store.coach); replay.begin(session.kind === 'lesson' ? !session.demo : session.kind === 'free' && !session.mates && !session.cup && !session.play);
  document.body.classList.add('flying'); document.body.classList.remove('quiz', 'carry'); (document.activeElement as HTMLElement)?.blur();
  if (touchDevice && !input.pad) input.source = 'touch';
  document.body.classList.toggle('touch', input.source === 'touch'); document.body.classList.toggle('tilts', !!drone.spec.gimbal && session.kind !== 'lesson');
  goFullscreen(); stayAwake();
  renderFlight();
}

/** Android can hide the browser bars and turn the screen. iPhones cannot; there, Add to Home Screen does the same. */
function goFullscreen() {
  if (input.source !== 'touch' || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch(() => { /* not allowed here: carry on in the page */ });
}
/** Somebody flying with a radio never touches the computer, so its screen would go to sleep. */
let awake: { released: boolean } | null = null;
function stayAwake() {
  if (awake && !awake.released) return;
  void navigator.wakeLock?.request('screen').then((l) => { awake = l; }).catch(() => { /* optional */ });
}
const buzz = (ms: number) => { if (input.source === 'touch') navigator.vibrate?.(ms); };

function onLesson(e: RunnerEvent) {
  if (session.kind !== 'lesson') return;
  if (e === 'gate') { sound.beep([880]); buzz(15); }
  if (e === 'item') { sound.beep([990, 1320], 0.06); buzz(20); }
  if (e === 'photo') sound.beep([2100], 0.015);
  if (e === 'latch') { sound.beep([440, 660]); buzz(40); say('Hooked on', 1.2); }
  if (e === 'release') { sound.beep([660, 440]); buzz(30); say('Let go', 1); }
  if (e === 'step') { sound.beep([660, 990]); buzz(25); say('Well done', 1.1); }
  if (e === 'retry' || e === 'missed' || e === 'scare') sound.beep([330, 220], 0.12);
  if (e === 'crash') { sound.crash(); buzz(120); crashed(); if (!session.demo) session.order?.crashed(); }
  if (e === 'retry' && !session.demo) session.order?.restarted();
  if (e === 'missed' && !session.demo) habits.missed(drone.mode);
  if (e === 'retry' && !session.demo && session.runner.notice.startsWith('The battery was empty')) habits.empty();
  if (e === 'done') { sound.beep([660, 880, 1320], 0.12); finishLesson(); }
}

/** The same mission once more, for the same customer if there is one. */
function restart(demo: boolean) {
  const s = session; return () => { if (s.kind !== 'lesson') return; if (s.flown && !demo) s.order?.restarted(); startLesson(s.lesson, demo, s.order, s.flown); };
}
function finishLesson() {
  if (session.kind !== 'lesson') return;
  const { runner: r, demo, order } = session, lesson = order?.base ?? session.lesson;
  paused = true;
  if (demo) return showModal(h('h2', {}, 'Your turn'), h('p', {}, 'That is one way to fly it. It does not need to look the same when you do it.'), h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: restart(false) }, 'Fly it myself'), h('button', { class: 'btn', onclick: restart(true) }, 'Show me again')));
  if (missions.finish(lesson, r)) return;
  if (session.day && !store.jobDays.includes(session.day)) store.jobDays.push(session.day);
  store.deliveries = deliveries(store) + drops(lesson);
  store.stars[lesson.id] = Math.max(store.stars[lesson.id] ?? 0, r.stars);
  const key = bestKey(lesson, drone.mode); if (session.lesson.drone === lesson.drone) store.best[key] = Math.min(store.best[key] ?? Infinity, r.time); habits.done(lesson.id); save();
  if (order) return showModal(h('h2', {}, lesson.title), starRow(r.stars), badgeNotice(), ...order.done(r.time));
  const clean = r.slips === 0, all = listOf(lesson), next = all[all.indexOf(lesson) + 1];
  const line = (ok: boolean, a: string, b: string) => h('li', { class: ok ? '' : 'no' }, h('span', {}, `${ok ? '★' : '☆'} ${a}`), h('span', {}, b));
  showModal(
    h('h2', {}, lesson.title), starRow(r.stars), badgeNotice(),
    h('ul', { class: 'checks' }, line(true, 'Finished', ''), line(clean, 'No crash or restart', clean ? '' : `${r.slips}`), line(r.time <= lesson.par, `Under ${lesson.par} seconds`, `${r.time.toFixed(0)} s`)), adviceCard(brief, lesson),
    h('div', { class: 'row' },
      next && h('button', { class: 'btn go', onclick: () => brief(next) }, `Next: ${next.title}`),
      h('button', { class: 'btn', onclick: () => startLesson(lesson) }, 'Fly it again'), h('button', { class: 'btn', onclick: () => openMenu(tabOf(lesson)) }, isJob(lesson) ? 'All jobs and games' : 'All lessons')));
}

function pause(why = 'Paused') {
  if (session.kind === 'menu' || paused) return;
  paused = true; pauseCard(why);
}
function pauseCard(why: string) {
  if (session.kind === 'menu') return;
  const s = session, together = s.kind === 'free' && !!s.mates && !s.mates.room.over;
  showModal(
    h('h2', {}, why),
    together && h('p', {}, s.mates!.room.plan.mode === 'race' ? 'Your friends keep flying, and so does the clock. If you leave, you give up this race.' : s.mates!.room.plan.mode === 'tag' ? 'The game goes on. If you leave, you are out of this game.' : 'Your friends keep flying. If you leave, you go back to the room.'),
    s.kind === 'lesson' && s.order && s.flown && h('p', {}, s.order.leaving),
    why !== 'Paused' && h('p', {}, 'Plug it back in, move a stick, then continue. A real drone would now follow its failsafe.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn go', onclick: resume }, 'Continue'),
      !(s.kind === 'free' && s.mates) && h('button', { class: 'btn', onclick: () => (s.kind === 'lesson' ? restart(!!s.demo)() : s.again()) }, 'Start again'),
      h('button', { class: 'btn', onclick: () => (s.kind !== 'lesson' ? s.back() : s.order ? s.order.left(!!s.flown) : missions.leave(s.lesson) || openMenu(tabOf(s.lesson))) }, 'Leave')),
    s.kind === 'free' && !!s.fly.tricks && h('button', { class: 'link mt', onclick: () => tricksPage({ shell: showModal, back: () => pauseCard(why) }) }, 'See the tricks'),
    s.kind === 'lesson' && !s.demo && !s.lesson.bench && !isOwn(s.lesson) && h('p', { class: 'mt' }, 'Stuck? ', h('button', { class: 'link', onclick: restart(true) }, 'Watch the demo of this lesson')),
    replay.clip && h('button', { class: 'link mt', onclick: () => { ui.querySelector('.modal')?.remove(); replay.play(() => pauseCard(why)); } }, 'Watch the last crash'),
    camera === 'fpv' && h('div', { class: 'pick mt' }, h('span', {}, 'Crosshair'), crossPicker()),
    input.source !== 'touch' && h('p', { class: 'small muted mt' }, ([
      ...(input.source === 'keyboard' ? [['Space', 'motors'], ['W', 'up'], ['S', 'down'], ['A', 'turn left'], ['D', 'turn right'], ['Arrows', 'move'], ['Shift', 'move faster']] : []), ['R', 'restart'], ['C', 'camera'],
      ...(s.kind === 'lesson' ? (s.lesson.steps.some((x) => x.kind === 'drop') ? [['E', 'let go of the load']] : []) : drone.spec.work ? [] : [['M', 'flight mode']]), ...(drone.spec.gimbal && s.kind !== 'lesson' ? [['Q', 'camera up'], ['Z', 'camera down']] : [])] as string[][]).map(([k, what]) => h('span', { class: 'keys' }, h('span', { class: 'key' }, k), ` ${what}`))));
}
function resume() { paused = false; ui.querySelector('.modal')?.remove(); (document.activeElement as HTMLElement)?.blur(); }
function showModal(...kids: (Node | string | false | null | undefined)[]) {
  ui.querySelector('.modal')?.remove();
  ui.append(h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'card' }, ...kids)));
  (ui.querySelector('.modal .btn') as HTMLElement)?.focus();
}

/* ------------------------------------------------------------------ controls */
input.onAction = (a: Action) => {
  if (replay.playing) return replay.stop();
  if (a === 'pause' && session?.kind === 'free' && (session.cup?.flight.result || session.play?.over)) return;
  if (a === 'pause' && paused && ui.querySelector('.card .tricks')) return pauseCard('Paused');
  if (a === 'pause') return paused && ui.querySelector('.modal') && session.kind === 'lesson' && session.runner.done ? undefined : paused ? resume() : pause();
  if (!flying()) return;
  if (a === 'replay') return replay.ask();
  if (a === 'camera') return setCamera(camera === 'fpv' ? 'chase' : camera === 'chase' ? 'los' : 'fpv');
  if (session.kind === 'lesson' && session.demo) return;
  if (a === 'reset') { if (session.kind === 'lesson') { session.runner.again(); session.order?.restarted(); } else if (session.kind === 'free') session.fly.reset(); }
  if (a === 'release') playing()?.release();
  if (a === 'release' && session.kind === 'lesson') {
    if (session.runner.step.kind === 'drop') session.runner.release(); else if (session.runner.carrying) say('The hook is locked until you reach the target', 1.8);
  }
  if (a === 'mode' && session.kind === 'free') drone.spec.work ? say('This drone always levels itself', 1.8) : setMode(drone.mode === 'angle' ? 'horizon' : drone.mode === 'horizon' ? 'acro' : 'angle');
  if (a === 'toggleArm') a = drone.armed ? 'disarm' : 'arm';
  if (a === 'disarm' && drone.armed) { drone.disarm(); sound.beep([520, 390]); say('Disarmed', 1.2); }
  if (a === 'arm' && !drone.armed) {
    const step = session.kind === 'lesson' ? session.runner.step.kind : null;
    if (step === 'stick' || step === 'quiz') return;
    const why = drone.arm(input.sticks.throttle);
    if (why) { sound.beep([220]); say(why); } else { sound.beep([780, 1040]); say('Armed', 1.2); }
  }
};
const VIEWS: [ViewMode, string][] = [['fpv', 'FPV'], ['chase', 'Behind'], ['los', 'Ground']];
function setCamera(v: ViewMode) {
  camera = v;
  // The nose-in lesson needs the ground view, so switching there does not change the view used elsewhere.
  if (session.kind !== 'lesson' || session.lesson.view !== 'los') { store.settings.view = v; save(); }
  showView();
}
const showView = () => { ui.querySelectorAll('.viewbtn').forEach((t) => { setText(t, `View: ${VIEWS.find(([v]) => v === camera)![1]}`); }); ui.querySelectorAll('.views button:not(.menu)').forEach((b, i) => b.setAttribute('aria-pressed', String(VIEWS[i][0] === camera))); };
function setMode(m: FlightMode) { if (drone.mode === m || drone.spec.work) return; drone.mode = m; store.free.mode = m; save(); say(`${m[0].toUpperCase()}${m.slice(1)} mode`, 1.4); }
input.onLost = () => { replay.stop(); if (flying()) pause('Controller lost'); };
input.onFound = () => { document.body.classList.remove('touch'); if (session?.kind === 'menu') renderMenu(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// iOS Safari ignores user-scalable=no; a pinch or a double tap must not zoom the cockpit.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (document.body.classList.contains('flying') && !(e.target as HTMLElement).closest('.card,.task')) e.preventDefault(); }, { passive: false });
addEventListener('resize', () => { view.resize(); hud.resize(); });
addEventListener('keydown', (e) => {
  const n = Number(e.key);
  if (n >= 1 && flying() && session.kind === 'lesson' && session.runner.step.kind === 'quiz') (ui.querySelectorAll('.answers button')[n - 1] as HTMLElement)?.click();
});

/* ------------------------------------------------------------------ flight screen */
let live: (() => void) | null = null, flyBar: FlyBar | null = null;
function renderFlight() {
  document.body.classList.toggle('demo', session.kind === 'lesson' && !!session.demo); document.body.classList.toggle('bench', session.kind === 'lesson' && !!session.lesson.bench);
  ui.replaceChildren(h('div', { class: 'static' }), touchPads(), h('div', { class: 'views', role: 'group', 'aria-label': 'Camera view' },
    VIEWS.map(([v, name]) => h('button', { title: 'C changes the view', onclick: (e: Event) => { setCamera(v); (e.currentTarget as HTMLElement).blur(); } }, name)), h('button', { class: 'menu', title: 'Esc opens the menu', onclick: () => pause() }, 'Menu')));
  showView();
  live = flyBar = null;
  if (session.kind === 'free' && session.cup) { ui.append(session.cup.root, session.cup.count); return; }
  if (session.kind === 'free' && session.play) { const b = new ModeBar(session.fly as ModeFlight, session.play.p.title, (t) => speak(t, hands())); ui.append(b.root); live = () => b.update(); return; }
  if (session.kind === 'free') { const m = session.mates, l = session.fly.laps, b = (flyBar = new FlyBar(session.fly, m && l ? () => ({ lap: Math.max(1, Math.ceil(m.room.passes / l.gates.length)), laps: m.room.plan.laps, done: m.done }) : undefined)); ui.append(b.root); if (m) ui.append(m.list, m.count); live = () => b.update(clock); }
  if (session.kind !== 'lesson') return;
  const s = session, r = s.runner;
  const step = h('span'), left = h('span'), text = h('div', { class: 'do' }), coach = h('div', { class: 'coach', 'aria-live': 'polite' }), tip = h('div', { class: 'tip small' }), data = h('div', { class: 'data' }), bar = h('i'), prog = h('div', { class: 'progress' }, bar), answers = h('div', { class: 'answers' });
  const help = h('button', { class: 'help', onclick: restart(true) }, 'Stuck? Watch the demo');
  // On a phone the whole text shows for a moment, then only the coaching stays. A tap brings the text back.
  let openUntil = 0, stepShown = -1;
  const task = h('div', { class: 'task', onclick: (e: Event) => { if ((e.target as HTMLElement).tagName !== 'BUTTON') openUntil = task.classList.contains('mini') ? clock + 8 : 0; } }, h('div', { class: 'step' }, step, left), text, coach, tip, data, prog, answers, help);
  ui.append(task);
  if (s.demo) ui.append(h('div', { class: 'demo-tag' }, 'Demo', h('button', { class: 'btn', onclick: restart(false) }, 'Fly it myself'), h('button', { class: 'btn only-touch viewbtn', onclick: () => input.onAction('camera') }, 'View'), h('button', { class: 'btn only-touch', onclick: () => pause() }, 'Menu')));
  showView();
  let shown = '';
  const set = setText;
  live = () => {
    const st = r.step, who = hands(), key = `${r.index}|${r.picked}|${camera}|${who.source}|${who.armSwitch}|${drone.crashed}`;
    if (key !== shown) {
      shown = key; set(step, `${s.lesson.title}  ${Math.min(r.index + 1, s.lesson.steps.length)}/${s.lesson.steps.length}`); set(text, speak(st.text, who)); document.body.classList.toggle('quiz', st.kind === 'quiz'); document.body.classList.toggle('carry', st.kind === 'drop' && !s.demo);
      set(tip, store.settings.hints ? speak(st.tipIn?.[camera] ?? st.tip ?? '', who) : ''); task.classList.toggle('alarm', !!st.alarm);
      answers.replaceChildren(...(st.kind === 'quiz' ? [
        ...st.options.map((o, i) => h('button', { class: r.picked === i ? (i === st.answer ? 'right' : 'wrong') : '', onclick: () => { r.answer(i); sound.beep(i === st.answer ? [660, 880] : [260]); } }, o)),
        ...(r.picked === null ? [] : r.picked === st.answer ? [h('p', {}, st.why), h('button', { class: 'btn go', onclick: () => r.continueQuiz() }, 'Continue')] : [h('p', {}, 'Not that one. Try again.')])] : []));
      answers.style.display = st.kind === 'quiz' ? '' : 'none'; coach.style.display = st.kind === 'quiz' ? 'none' : '';
      prog.style.display = r.job || ['hover', 'recover', 'stick', 'gates', 'charge', 'signal'].includes(st.kind) ? '' : 'none';
    }
    set(coach, drone.freeze > 0 ? `Get ready${who.radio && who.source === 'controller' ? ': throttle a little below the middle' : ''}. ${Math.ceil(drone.freeze)}` : r.time < r.noticeUntil && r.notice ? speak(r.notice, who) : store.settings.hints || drone.onGround ? speak(r.coach, who) : '');
    // Green means carry on, orange means do something.
    if (stepShown !== r.index) { stepShown = r.index; openUntil = clock + 6; }
    const mini = who.source === 'touch' && st.kind !== 'quiz' && !st.alarm && clock > openUntil; task.classList.toggle('mini', mini); task.classList.toggle('silent', !coach.textContent);
    coach.classList.toggle('good', !(r.time < r.noticeUntil && r.notice) && (/^(Good|Hooked|Climbing\. Good)/.test(r.coach) || (r.ok && !/\{[tpyr][+-]\}/i.test(r.coach)))); set(data, mini ? r.status.split('   ').slice(0, 2).join('   ') : r.status); data.style.display = r.status ? '' : 'none';
    // Offer a demonstration to somebody who has been trying the same thing for a while.
    help.style.display = !s.demo && !s.lesson.bench && !isOwn(s.lesson) && st.kind !== 'quiz' && (r.crashes + r.retries >= 3 || r.stepTime > (r.job ? s.lesson.par : 45)) ? '' : 'none';
    set(left, st.alarm ? `${st.alarm}${r.timeLeft === null ? '' : `  ${Math.ceil(r.timeLeft)} s`}` : r.timeLeft === null ? '' : `${Math.ceil(r.timeLeft)} s`);
    bar.style.width = `${(st.kind === 'gates' ? r.gateIndex / st.gates.length : r.hold) * 100}%`;
  };
}

function touchPads() {
  // Put a thumb down anywhere on its half of the screen: the stick comes to the thumb.
  const stick = (side: 'l' | 'r') => {
    const m2 = store.settings.stickMode === 2, words = side === 'l' ? (m2 ? 'climb and turn' : 'move and turn') : m2 ? 'move' : 'climb';
    const nub = h('i'), base = h('div', { class: `stick ${side}` }, h('em'), nub, h('span', {}, words)), zone = h('div', { class: `zone-touch ${side}`, 'data-stick': side }, base);
    let cx = 0, cy = 0, k = 1;
    const move = (e: PointerEvent) => {
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy), f = d > k ? k / d : 1;
      input.touch[side] = [(dx * f) / k, (-dy * f) / k]; nub.style.transform = `translate(${dx * f}px,${dy * f}px)`;
    };
    zone.onpointerdown = (e) => {
      if (zone.dataset.id) return;
      zone.dataset.id = String(e.pointerId); zone.setPointerCapture(e.pointerId); input.source = 'touch';
      const b = base.getBoundingClientRect(), z = zone.getBoundingClientRect(), r = b.width / 2; k = r - 14;
      const near = Math.hypot(e.clientX - b.left - r, e.clientY - b.top - r) < r;
      if (near) { cx = b.left + r; cy = b.top + r; } else {
        cx = Math.max(z.left + r, Math.min(z.right - r, e.clientX)); cy = Math.max(z.top + r, Math.min(z.bottom - r, e.clientY));
        base.style.transform = `translate(${cx - b.left - r}px,${cy - b.top - r}px)`;
      }
      base.classList.add('held'); move(e);
    };
    zone.onpointermove = (e) => { if (zone.dataset.id === String(e.pointerId)) move(e); };
    zone.onpointerup = zone.onpointercancel = (e) => {
      if (zone.dataset.id !== String(e.pointerId)) return;
      delete zone.dataset.id; input.touch[side] = [0, 0]; nub.style.transform = base.style.transform = ''; base.classList.remove('held');
    };
    return zone;
  };
  input.touch.l = [0, 0]; input.touch.r = [0, 0];
  const b = (t: string, a: Action, cls = '') => h('button', { class: cls, onclick: () => input.onAction(a) }, t);
  return h('div', { class: 'pads' }, stick('l'), stick('r'), h('div', { class: 'touchbar' }, b('Start motors', 'toggleArm', 'power'), b('Let go', 'release', 'letgo'), b('Restart', 'reset', 'again'), b('View', 'camera', 'viewbtn'), b('Menu', 'pause')), tiltPad(input));
}
/** In a demo, the sticks on the screen move as the demo pilot moves them. */
function showDemoSticks(s: typeof input.sticks) {
  const m2 = store.settings.stickMode === 2, hover = holdThrottle(drone), t = s.throttle >= hover ? (s.throttle - hover) / (1 - hover) : (s.throttle - hover) / hover;
  const at = { l: [s.yaw, m2 ? t : s.pitch], r: [s.roll, m2 ? s.pitch : t] };
  for (const side of ['l', 'r'] as const) { const n = ui.querySelector<HTMLElement>(`.stick.${side} i`); if (n) n.style.transform = `translate(${at[side][0] * 46}px,${-at[side][1] * 46}px)`; }
}
function showTouchHint(hint?: StickHint) {
  const m2 = store.settings.stickMode === 2, up = hint?.throttle === undefined ? undefined : hint.throttle >= 0.99 ? 1 : hint.throttle <= 0.01 ? -1 : drone.onGround ? 0.5 : undefined;
  const want = { l: [hint?.yaw, m2 ? up : hint?.pitch], r: [hint?.roll, m2 ? hint?.pitch : up] };
  for (const side of ['l', 'r'] as const) {
    const g = ui.querySelector<HTMLElement>(`.stick.${side} em`), [x, y] = want[side]; if (!g) continue;
    g.style.display = x || y ? '' : 'none'; g.style.transform = `translate(${(x ?? 0) * 46}px,${-(y ?? 0) * 46}px)`;
  }
}

/* ------------------------------------------------------------------ menu */
const TABS: [Tab, string][] = [['lessons', 'Lessons'], ['jobs', 'Jobs and games'], ['modes', 'Challenges'], ['race', 'Race'], ['free', 'Free flight'], ['controller', 'Controller'], ['settings', 'Settings'], ['rules', 'India rules']];
function shell(...kids: (Node | string | false | null | undefined)[]) {
  ui.replaceChildren(h('div', { class: 'panel' },
    h('header', { class: 'bar' }, h('h1', {}, 'FPV Flight School'), langButton(),
      h('nav', { class: 'tabs' }, TABS.map(([id, name]) => h('button', { 'aria-current': id === tab && 'page', onclick: () => openMenu(id) }, name)))),
    h('div', { class: 'scroll' }, ...kids)));
}
function statusBar() {
  const p = input.pad, ok = p && input.sure;
  return h('div', { class: `status ${ok ? 'ok' : p ? 'ask' : ''}` }, h('span', { class: 'dot' }),
    p ? (ok ? `${input.name} is ready.` : `${input.name} found. Run the setup once.`) : touchDevice ? 'Touch sticks are ready.' : 'No controller yet. Plug it in and push a stick all the way, or use the keyboard.',
    h('button', { onclick: () => openMenu('controller') }, ok ? 'Check sticks' : p ? 'Set up' : 'Connect'));
}
function renderMenu() {
  live = null;
  if (tab === 'lessons') lessonsPage();
  if (tab === 'jobs') jobsPage();
  if (tab === 'modes') modesPage();
  if (tab === 'race') race.home();
  if (tab === 'free') freePage();
  if (tab === 'controller') { shell(controllerPage.root); controllerPage.render(); }
  if (tab === 'settings') settingsPage();
  if (tab === 'rules') shell(...rulesPage());
}

const friends: FriendsPages = new FriendsPages({ shell, field: (...a) => field(...a), modal: (...k) => { if (session.kind !== 'menu') paused = true; showModal(...k); }, close: () => ui.querySelector('.modal')?.remove(), home: () => openMenu('race'), fly: flyFriends, flying: () => session.kind === 'free' && !!session.mates, land: () => openMenu('race', false), say, beep: (n) => sound.beep(n) });
const race = new RacePages({ log: openLog, home: () => openMenu('race'), land: () => openMenu('race', false), cup: startCup, friends: () => friends.card(), shell, field: (...a) => field(...a), fly: startCourse, place: (c) => { if (session.kind === 'menu') backdrop(c.map as MapId); }, lesson: (id) => brief(LESSONS.find((l) => l.id === id)!), screen: (e) => ui.replaceChildren(e), modal: showModal, close: () => ui.querySelector('.modal')?.remove() });
const missions = new MissionPages({ shell, screen: (e) => ui.replaceChildren(e), modal: showModal, close: () => ui.querySelector('.modal')?.remove(), place: (m) => { if (session.kind === 'menu') backdrop(m); }, fly: (l) => startLesson(l), home: () => openMenu('jobs'), land: () => openMenu('jobs', false) });
/** Opened from a link with a course in it. The link is taken out of the address, so a reload does not ask again. */
function fromLink() {
  const join = location.hash.startsWith(JOIN), sent = location.hash.startsWith(MISSION); if (!join && !sent && !location.hash.startsWith(MARK)) return;
  const text = location.hash; history.replaceState(null, '', location.pathname + location.search);
  if (join) { if (session?.kind !== 'menu') openMenu('race', false); tab = 'race'; friends.link(text); return; }
  if (sent) { openMenu('jobs'); return missions.open(text); }
  openMenu('race'); race.open(text);
}
addEventListener('hashchange', fromLink);

function openLog() { shell(logPage(renderMenu)); }
function lessonsPage() {
  const next = nextOf(LESSONS), done = LESSONS.filter((l) => store.stars[l.id]).length;
  shell(langOffer(), statusBar(),
    h('section', { class: 'next' }, h('p', { class: 'muted' }, done ? `${done} of ${LESSONS.length} lessons done. Next:` : `${LESSONS.length} lessons, from first take-off to racing. Start with:`),
      h('h2', {}, next.title), h('p', {}, next.goal), h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => brief(next) }, 'Open lesson')),
      h('p', { class: 'more' }, 'Can you take off and hover already? Then try ', h('button', { class: 'link', onclick: () => openMenu('jobs') }, 'jobs and games'), ': deliveries, mapping, rescue, balloons.'),
      h('p', { class: 'more' }, 'Rolls, flips and full control: that is ', h('b', {}, 'acro mode'), '. Start with ', h('button', { class: 'link', onclick: () => brief(LESSONS.find((l) => l.id === 'acrohover')!) }, 'Acro: hold it level'), '.'),
      !done && h('p', { class: 'more' }, 'FPV means first person view: you fly by the picture from the camera on the drone.'),
      done > 0 && h('p', { class: 'more' }, "Today's course: ", h('button', { class: 'link', onclick: () => { openMenu('race'); race.course(today()); } }, today().name), `, ${today().gates.length} gates against the clock.`)),
    adviceCard(brief), logCard(openLog), ...modules(MODULES));
}
function modules(list: typeof MODULES) {
  let n = 0;
  return list.map((m) => h('section', { class: 'module' }, h('h3', {}, m.title), h('p', { class: 'muted' }, m.about),
    ...m.lessons.map((l) => h('button', { class: 'lesson', onclick: () => brief(l) }, h('span', { class: 'n' }, String(++n)), h('span', {}, h('b', {}, l.title), h('span', { class: 'goal' }, l.goal)), starRow(store.stars[l.id] ?? 0)))));
}
function jobsPage() {
  const next = nextOf(ACTIVITIES), done = ACTIVITIES.filter((l) => store.stars[l.id]).length, fresh = !LESSONS.some((l) => store.stars[l.id]) && !done;
  shell(statusBar(), dailyJob(brief),
    h('section', { class: 'next' }, h('p', { class: 'muted' }, done ? `${done} of ${ACTIVITIES.length} done. Next:` : `${ACTIVITIES.length} real jobs and games. The drone levels itself, and in five games you can also choose acro. Start with:`),
      h('h2', {}, next.title), h('p', {}, next.goal), h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => brief(next) }, 'Open next job'), logLink(openLog)),
      h('p', { class: 'more' }, 'The numbers are a good order, but nothing is locked. For quick fun, go to the games at the end.', fresh && ' If you have never flown, do ', fresh && h('button', { class: 'link', onclick: () => brief(LESSONS.find((l) => l.id === 'takeoff')!) }, 'Take off and land'), fresh && ' first.')),
    missions.card(), ...modules(ACTIVITY_MODULES));
}

const modeHost: ModeHost = {
  shell, field: (...a) => field(...a), start: startPlay, fly: (l, o, demo) => startLesson(l, demo, o), read: (t) => reading(t), picture: (m) => mapPicture(m), home: () => openMenu('modes'), backdrop: (m, t) => backdrop(m as MapId, t),
  seg: (value, options, pick) => h('div', { class: 'seg' }, options.map(([v, t]) => h('button', { 'aria-pressed': String(v === value), onclick: () => pick(v) }, t))),
};
function modesPage() {
  shell(statusBar(), h('h2', {}, 'Challenges'), h('p', {}, 'Longer games with their own rules. Your best scores are kept.'),
    h('div', { class: 'maps' }, MODES.map((m) => h('button', { class: 'map', onclick: () => { ui.querySelector('.scroll')?.scrollTo(0, 0); m.page(modeHost); } }, h('img', { src: mapPicture(m.map), alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, m.title), m.about, m.note?.() ? h('span', { class: 'best' }, m.note()) : null)))));
}
const mapPicture = (id: string) => `./maps/${id}.jpg?v=3`;

function brief(l: Lesson) {
  tab = tabOf(l); if (session.kind !== 'menu') openMenu(tab);
  // The place this mission is flown in, with the demo pilot already at work. The first lesson has nothing to show from the air.
  backdrop(l.map, l.time, l.bench || l.steps.some((s) => s.kind === 'quiz') ? undefined : l);
  const mode = modeFor(l, store.gameMode), best = store.best[bestKey(l, mode)], before = LESSONS.concat(ACTIVITIES).find((x) => x.id === l.after);
  shell(h('img', { class: 'place', src: mapPicture(l.map), alt: `Map: ${getMap(l.map).name}` }), h('p', { class: 'muted' }, `${isJob(l) ? 'Number' : 'Lesson'} ${listOf(l).indexOf(l) + 1}${isJob(l) ? `, ${getMap(l.map).name}` : ''}. ${{ angle: 'The drone levels itself', horizon: 'Horizon mode', acro: 'Acro: you level the drone' }[mode]}, ${l.view === 'los' ? 'starting from the ground view' : 'through the camera'}`),
    h('h2', {}, l.title), h('p', {}, h('strong', {}, l.goal)), ...l.brief.map((b) => remade(h('p'), () => rich(reading(b)))),
    canChoose(l) && field('Flight mode', { angle: 'The drone levels itself.', horizon: 'It levels itself, but a full stick flips it.', acro: 'You level the drone. Best times are kept apart.' }[mode], modeHost.seg(mode, [['angle', 'Self-level'], ['horizon', 'Horizon'], ['acro', 'Acro']], (m) => { const at = ui.querySelector('.scroll')!.scrollTop; store.gameMode[l.id] = m; save(); brief(l); ui.querySelector('.scroll')!.scrollTop = at; })),
    l.watch && h('h3', {}, isJob(l) ? 'Watch out for' : 'Common mistakes'), l.watch && h('ul', { class: 'watch' }, l.watch.map((w) => h('li', {}, w))),
    touchDevice && !input.pad && h('p', { class: 'small muted turn-phone' }, 'Turn your phone sideways for a wider view.'),
    h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => startLesson(l) }, 'Start'), !['sticks', 'preflight'].includes(l.id) && h('button', { class: 'btn', onclick: () => startLesson(l, true) }, 'Show me first'), h('button', { class: 'btn', onclick: () => openMenu(tabOf(l)) }, 'Back')),
    before && !store.stars[before.id] && h('p', { class: 'small mt' }, 'It helps to do this first: ', h('button', { class: 'link', onclick: () => brief(before) }, before.title)),
    h('p', { class: 'small muted mt' }, `Three stars: finish, no crash or restart, under ${l.par} seconds.${l.whole ? ' This is one flight: after a crash it starts again from the beginning.' : ''}${best ? ` Your best${mode === l.mode ? '' : ` in ${mode}`}: ${best.toFixed(0)} s.` : ''}`),
    l.dgca && h('p', { class: 'small muted' }, `Similar to DGCA syllabus exercise ${l.dgca}.`));
}

/** Colours for the cross in the FPV view. Also on the pause screen, where the change shows at once. */
const crossPicker = () => {
  const row = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Crosshair colour' }, (Object.keys(CROSS) as Cross[]).map((k) => h('button', { title: k, 'aria-label': k, 'aria-pressed': String(store.settings.cross === k), style: `--c: ${CROSS[k]}`, onclick: (e: Event) => {
    store.settings.cross = k; save(); row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
  } })));
  return row;
};
const seg = <T extends string | number | boolean>(value: T, options: [T, string][], pick: (v: T) => void) =>
  h('div', { class: 'seg' }, options.map(([v, t]) => h('button', { 'aria-pressed': String(v === value), onclick: () => { pick(v); save(); renderMenu(); } }, t)));
const field = (name: string, help: string, control: Node) => h('div', { class: 'field' }, h('div', {}, h('strong', {}, name), help && h('small', {}, help)), control);

/** A map may suggest a drone. The one used before comes back on the next map, unless the pilot chose in between. */
function pickMap(id: MapId) {
  const f = store.free, tip = suits(getMap(id)); f.map = id;
  if (tip && tip !== f.drone) { f.before ??= f.drone; f.drone = tip; } else if (!tip && f.before) { f.drone = f.before; delete f.before; }
}
const lapOf = (id: MapId) => { const c = builtIn(id), t = c && bestLap(c); return t ? ` Best lap: ${seconds(t)}.` : ''; };
function trickList() {
  tricksPage({ shell, back: () => openMenu('free'), fly: (mode) => { store.free.mode = mode; save(); startFree(); }, lesson: (id) => brief(LESSONS.find((l) => l.id === id)!), title: (id) => LESSONS.find((l) => l.id === id)!.title });
}
function freePage() {
  const f = store.free, tip = suits(getMap((MAP_IDS.includes(f.map as MapId) ? f.map : 'field') as MapId));
  const top = ui.querySelector('.scroll')?.scrollTop ?? 0; backdrop(freeMap(), f.time, undefined, f.weather);
  shell(h('h2', {}, 'Free flight'), h('p', {}, 'No tasks. Pick a place and fly. Rolls, flips and loops are named and scored: ', h('button', { class: 'link', onclick: trickList }, 'see the tricks'), '.', store.tricks.best > 0 && ` Best trick score: ${store.tricks.best}.`),
    h('div', { class: 'maps' }, MAP_IDS.map((id) => { const m = getMap(id); return h('button', { class: 'map', 'aria-pressed': String(f.map === id), onclick: () => { pickMap(id); save(); renderMenu(); } }, h('img', { src: mapPicture(id), alt: '', loading: 'lazy' }), h('div', {}, h('b', {}, m.name), m.blurb, lapOf(id))); })),
    h('div', { class: 'mt' },
      field('Drone', tip ? `The ${DRONES[tip].name.toLowerCase()} suits this place best. ${f.drone === tip ? '' : 'You chose another one.'}` : DRONES[f.drone]?.note ?? '', seg(f.drone, Object.values(DRONES).map((d) => [d.id, d.name]), (v) => { f.drone = v; delete f.before; })),
      DRONES[f.drone]?.work ? field('Mode', DRONES[f.drone].hold ? 'It always levels itself. With a radio, the middle of the throttle keeps the height.' : 'It always levels itself.', h('span', {}, 'Self-level')) : field('Mode', { angle: 'Levels itself. No rolls or flips.', horizon: 'Levels itself, but full stick flips.', acro: 'No levelling at all.' }[f.mode], seg<FlightMode>(f.mode, [['angle', 'Self-level'], ['horizon', 'Horizon'], ['acro', 'Acro']], (v) => (f.mode = v))),
      field('Time', '', seg(f.time, [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], (v) => (f.time = v))),
      field('Wind', '', seg(f.wind, [[0, 'None'], [3, 'Breeze'], [6, 'Strong']], (v) => (f.wind = v))),
      field('Weather', { clear: '', rain: 'A wet camera, and a little more wind.', fog: 'You see about 60 metres.' }[f.weather], seg<Weather>(f.weather, [['clear', 'Clear'], ['rain', 'Rain'], ['fog', 'Fog']], (v) => (f.weather = v)))));
  // Below the list, not in it: the way to start is always on the screen.
  ui.querySelector('.panel')!.append(h('div', { class: 'launch' }, h('div', {}, h('b', {}, getMap((MAP_IDS.includes(f.map as MapId) ? f.map : 'field') as MapId).name), h('span', {}, `${(DRONES[f.drone] ?? DRONES.trainer).name}, ${{ angle: 'self-level', horizon: 'horizon', acro: 'acro' }[droneMode(DRONES[f.drone] ?? DRONES.trainer, f.mode)]} mode`)), h('button', { class: 'btn go', onclick: startFree }, 'Fly')));
  ui.querySelector('.scroll')!.scrollTop = top;
}

function settingsPage() {
  const s = store.settings, onOff: [boolean, string][] = [[true, 'On'], [false, 'Off']];
  const top = ui.querySelector('.scroll')?.scrollTop ?? 0;
  const range = (k: 'tilt' | 'fov' | 'volume', min: number, max: number, step: number, unit: (v: number) => string) => {
    const val = h('span', { class: 'val' }, unit(s[k]));
    return h('div', {}, h('input', { type: 'range', min, max, step, value: s[k], 'aria-label': k, oninput: (e: Event) => { s[k] = Number((e.target as HTMLInputElement).value); val.textContent = unit(s[k]); save(); } }), val);
  };
  shell(h('h2', {}, 'Settings'), langField(field),
    field('Rates', 'How fast the drone turns at full stick. Match your real drone later.', seg(s.rates, Object.entries(RATE_PRESETS).map(([k, v]) => [k as typeof s.rates, v.label]), (v) => (s.rates = v))),
    field('Stick display', 'Mode 2: throttle on the left. Mode 1: throttle on the right.', seg<1 | 2>(s.stickMode, [[2, 'Mode 2'], [1, 'Mode 1']], (v) => { s.stickMode = v; if (input.pad && !input.radio && !store.devices[input.pad.id]) input.forget(); })),
    field('Camera tilt', 'For free flight. Lessons choose their own, and the camera drone has a camera you tilt in flight.', range('tilt', 0, 50, 5, (v) => `${v}°`)),
    field('Field of view', 'Wider feels faster.', range('fov', 70, 115, 5, (v) => `${v}°`)),
    field('Sound', '', range('volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)),
    field('Ghost lap', 'In a race, your best lap flies with you as a see-through drone.', seg(s.ghost, onOff, (v) => (s.ghost = v))),
    field('Crosshair colour', 'The cross and the horizon line in the FPV view. You can also change it while flying: open the menu.', crossPicker()),
    field('Flight guides', 'In the Behind view: a ring that stays level, an arrow at the nose, and a line to the ground. In Behind and Ground: a tilt gauge. In wind: streaks in the air.', seg(s.guides, onOff, (v) => (s.guides = v))),
    field('Tips and stick hints', '', seg(s.hints, onOff, (v) => (s.hints = v))),
    field('Battery runs down', 'In free flight.', seg(s.battery, onOff, (v) => (s.battery = v))),
    field('India height reminder', 'Warns above 120 m in free flight.', seg(s.rules, onOff, (v) => (s.rules = v))),
    field('Graphics', 'Choose Low on a slow computer.', seg(s.quality, [['high', 'High'], ['low', 'Low']], (v) => { s.quality = v; drawn = ''; })),
    ...offlineFields(field),
    h('h3', {}, 'Progress'), h('p', { class: 'small muted' }, 'Stars, lap times and controller setups are saved in this browser only.'),
    h('h3', {}, 'Credits'), h('p', { class: 'small muted' }, 'Four models at the railway station are by Polyfork, under the licence CC BY 4.0. We joined their parts and made the files smaller.'),
    h('ul', { class: 'watch small' }, Object.values(MODELS).map((m) => h('li', {}, h('a', { href: m.page, target: '_blank', rel: 'noopener' }, asIs(m.name)))), h('li', {}, h('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener' }, asIs('CC BY 4.0')))),
    h('button', { class: 'btn', onclick: () => { if (confirm(tr('Delete your career, all stars, best times, challenge scores, ghosts, tricks, medals, cup results, pilot log and job days?'))) { store.deliveries = 0; store.scores = {}; store.modes = {}; store.coach = noHabits(); store.medals = {}; store.cup = {}; store.badges = []; store.jobDays = []; store.stars = {}; store.missionBest = {}; store.best = {}; store.laps = {}; store.streak = { last: '', run: 0, best: 0 }; store.tricks = { count: {}, best: 0, of: [] }; dropGhosts(); save(); renderMenu(); } } }, 'Delete my stars and times'));
  ui.querySelector('.scroll')!.scrollTop = top;
}

/* ------------------------------------------------------------------ main loop */
/** What is about to drive into the drone. One short horn for each. */
let horn = '';
const trafficNow = () => (session.kind === 'lesson' ? session.runner.traffic : session.kind === 'free' ? session.fly.traffic : null);
const params = new URLSearchParams(location.search), noRender = params.has('norender'); if (params.has('test')) view.only = params.get('fx');
let last = performance.now(), acc = 0;
/** Watch the frame rate. Below about 28 frames a second for three seconds, make the picture simpler. */
let slowSince = 0, average = 1 / 60;
function keepUp(now: number, dt: number) {
  average += (dt - average) * 0.05;
  if (average < 1 / 28 || document.hidden) { slowSince = now; return; }
  if (now - slowSince > 3000) { slowSince = now; average = 1 / 60; view.easeOff(); }
}
/** With a load, FPV pilots also need to see what is under the drone. */
const downBox = () => (!replay.playing && (session.kind === 'lesson' ? ['pickup', 'drop', 'lead'].includes(session.runner.step.kind) : playing()?.lookDown) && camera === 'fpv' && !drone.crashed && sideBox(input.source === 'touch').w >= 44 ? sideBox(input.source === 'touch') : null);
function draw() { view.render(); const b = downBox(); if (b) mission.lookDown(view.renderer, view.scene, drone, b); }
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  input.poll(dt, { hover: holdThrottle(drone), onGround: drone.onGround, armed: drone.armed, playing: flying(), lift: drone.mode === 'angle' && !(session.kind === 'lesson' && session.lesson.bench) ? (y) => liftThrottle(drone, y) : undefined });
  document.body.classList.toggle('touch', input.source === 'touch');
  if (session.kind === 'lesson') {
    const r = session.runner, sprung = session.demo ? false : input.source !== 'controller' || !!input.map?.sprung;
    r.restThrottle = sprung ? holdThrottle(drone) : null; r.reach = input.source === 'keyboard' ? 0.28 : input.source === 'touch' ? 0.6 : 0.85;
  }
  const power = ui.querySelector('.power');
  if (power) { setText(power, drone.armed ? 'Stop' : 'Start motors'); power.classList.toggle('on', drone.armed); }
  if (session.kind === 'menu' && tab === 'controller') controllerPage.tick(dt);
  if (session.kind === 'free' && input.source === 'controller' && input.modeSwitch) setMode(input.modeSwitch);

  if (!paused) {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= STEP && !paused) { acc -= STEP; tick(); }
  } else acc = 0;

  const menu = session.kind === 'menu', world = session.kind === 'free' ? session.fly.world : session.runner.world, map = world.map;
  if (session.kind !== 'free') {
    const r = session.runner, all = r.lesson.steps.slice(0, r.index).reduce((n, s) => n + (s.kind === 'gates' ? s.gates.length : 0), 0);
    view.showStep(r.done ? null : r.step, all, r.gateIndex, map.heightAt); view.setHoverOk(r.ok);
  } else if (session.fly.laps) view.showStep({ kind: 'gates', text: '', gates: session.fly.laps.gates }, 0, session.fly.laps.gate, map.heightAt);

  const seen = !noRender && (!menu || (innerWidth > 720 && innerHeight > 480 && !ui.querySelector('.builder'))); if (menu && seen) showBehind();
  const tilt = session.kind === 'lesson' ? session.runner.step.tilt ?? session.lesson.tilt : drone.spec.gimbal ? drone.camera : store.settings.tilt, mode = menu ? 'chase' : camera;
  if (session.kind === 'lesson' && drone.spec.gimbal) drone.camera = tilt; // A mission sets the camera itself.
  const shift = menu && innerWidth > 900 ? 360 : 0;
  if (shift || replay.playing) view.camera.setViewOffset(innerWidth, innerHeight, -shift, replay.lift, innerWidth, innerHeight); else if (view.camera.view) view.camera.clearViewOffset();
  view.guides = store.settings.guides && !menu;
  if (flying()) replay.watch(dt, input.sticks, input.source === 'controller');
  if (replay.playing) replay.draw(dt); else view.update(drone, mode, (session.kind === 'lesson' && session.lesson.eye) || map.pilot, tilt, store.settings.fov, dt, world.heightAt(drone.pos.x, drone.pos.z));
  showGhost();
  const moving = trafficNow(), past = replay.past; if (past) moving?.show(crashClock + past.after); else if (paused) moving?.show(moving.time);
  mission.past = past?.m ?? null; lively.update(moving, (session.kind === 'lesson' ? session.lesson.time ?? 'day' : session.kind === 'free' ? store.free.time : 'day') !== 'day', drone.pos); sky.update(dt, world, drone.wind, !menu && mode === 'fpv');
  if (!paused && (moving?.alert ?? '') !== horn) { horn = moving?.alert ?? ''; if (horn) sound.beep([392, 494], 0.16); }
  const arm = session.kind === 'free' && (session.cup || session.mates) ? speak('{Arm} now.', hands()) : '';
  if (session.kind === 'free') session.cup?.draw(view.camera, arm);
  if (session.kind === 'free' && session.mates) { const m = session.mates; m.send(now, drone.pos, drone.q, drone.crashed); m.draw(now, view.camera); m.text(now, drone.armed, arm); }
  if (session.kind === 'free') session.play?.view.update(dt, view.camera);
  noise.update(dt, !replay.playing && session.kind === 'lesson' && session.runner.signal && camera !== 'los' ? (1 - session.runner.signal.value) * (camera === 'fpv' ? 1 : 0.75) : 0);
  mission.update(session.kind !== 'free' && (!menu || seen) ? session.runner : null, dt);
  // On a phone, upright or sideways, the panel covers everything, and the course builder always does, so there is nothing to draw behind it.
  if (seen) { draw(); keepUp(now, dt); }
  sound.update(drone.power, flying(), mode === 'fpv' ? 0 : drone.pos.distanceTo(view.camera.position), drone.spec.look.tone);
  if (!menu && !replay.playing) drawHud(map.heightAt, tilt);
  document.body.classList.toggle('blind', blind());
  document.body.classList.toggle('crashed', !menu && !replay.playing && drone.crashed && camera === 'fpv');
  if (flying()) live?.();
}

function flyDemo(p: DemoPilot, r: LessonRunner) {
  const st = p.fly(r, STEP);
  if (p.wantArm === true && !drone.armed) drone.arm(st.throttle);
  if (p.wantArm === false) drone.disarm();
  if (p.wantRelease) r.release();
  drone.step(STEP, st, r.world); r.update(STEP, st);
}
function tick() {
  if (session.kind === 'menu') {
    const s = session; flyDemo(s.pilot, s.runner);
    if (s.runner.done) session = { kind: 'menu', runner: new LessonRunner(s.runner.lesson, drone), pilot: new DemoPilot() };
    return;
  }
  if (session.kind === 'lesson') {
    const { runner: r, demo } = session;
    if (demo) return flyDemo(demo, r);
    drone.step(STEP, input.sticks, r.world); replay.record(input.sticks); r.update(STEP, input.sticks); habits.see(r, STEP);
    return;
  }
  if (session.mates?.room.waiting) return;
  session.fly.tick(input.sticks); replay.record(input.sticks);
  finishCup(); finishPlay();
}
function finishCup() {
  if (session.kind !== 'free' || !session.cup?.flight.result || paused) return;
  paused = true; sound.beep([660, 880, 1320], 0.12); race.cup.results(session.cup.flight);
}

/** A drill without a picture. Looking at the drone itself, from the ground, still works. */
const blind = () => session.kind === 'lesson' && session.runner.blind && camera !== 'los' && !replay.playing && !session.runner.done;
function drawHud(heightAt: (x: number, z: number) => number, tilt: number) {
  // The limit in law counts from the ground. The reading counts from whatever is straight below: ground, roof or deck.
  const p = drone.pos, agl = Math.max(0, p.y - FOOT - heightAt(p.x, p.z)); let clear = (session.kind === 'free' ? session.fly.world : session.runner.world).clearance(p, drone.spec.radius);
  let quiet = false, plan: HudState['plan'] = null, focus: HudState['focus'] = null, name: string | undefined;
  let at: V3 | null = null, look: Look | null = null, goal: { at: V3; r: number; tall: number } | null = null, hint, sticks = input.sticks, time = drone.time, extra = '';
  if (session.kind === 'lesson') {
    const r = session.runner, s = r.step; time = r.time; hint = store.settings.hints && !session.demo && (s.kind !== 'arm' || hands().radio) ? s.hint : undefined;
    if (session.demo) sticks = session.demo.sticks;
    if (s.kind === 'hover') { goal = { at: s.at, r: s.r, tall: s.tall }; if (s.look && Math.hypot(p.x - s.at[0], p.z - s.at[2]) < s.r * 1.3) look = s.look; }
    if (s.kind === 'land' || s.kind === 'charge') goal = { at: [s.at[0], heightAt(...s.at) + FOOT, s.at[1]], r: s.r, tall: 0.15 };
    at = look ? look.at : s.kind === 'hover' ? s.at : s.kind === 'land' || s.kind === 'charge' ? [s.at[0], heightAt(...s.at) + 0.5, s.at[1]] : s.kind === 'gates' ? s.gates[r.gateIndex]?.at ?? null : null;
    const j = r.job, g = j?.guide;
    if (j instanceof Trolley && j.under(p)) clear = Math.min(clear, Math.max(0, p.y - FOOT - j.pos.y));
    if (j && g) {
      goal = { at: g.at, r: g.r, tall: g.tall }; at = g.look ?? g.at; name = g.label; quiet = s.kind === 'cover' || s.kind === 'search';
      if (j instanceof Cover) plan = { id: j, version: j.version, nx: j.nx, nz: j.nz, good: j.good, some: j.n, area: j.s.area, way: j.way, leg: j.leg, dots: [], at: [j.spot.x, j.spot.z] };
      if (s.kind === 'search') { const q = j as Search; plan = { id: j, version: 0, nx: 0, nz: 0, good: null, some: null, area: s.area, way: q.way, leg: q.leg, dots: q.at.filter((_, i) => q.found[i]).map((t) => [t[0], t[2]]), at: [p.x, p.z] }; focus = { angle: 24, part: q.focus, ok: r.ok }; }
      if (s.kind === 'inspect') focus = { angle: 11, part: (j as Inspect).focus, ok: r.ok };
      if (s.kind === 'film' || (s.kind === 'follow' && s.film)) focus = { angle: 27, part: r.hold, ok: r.ok };
    }
  } else if (session.kind === 'free') {
    quiet = !!session.cup || clock < messageUntil;
    const f = playing(); if (f) { goal = f.goal; at = f.goal?.at ?? null; name = f.goal?.label; time = f.clock; quiet ||= !!f.finder?.rec; }
    else {
    const l = session.fly.laps; if (l) { at = l.gates[l.gate].at; time = session.cup ? Math.max(0, session.cup.flight.time) : session.mates ? session.mates.time / 1000 : l.time(drone.time); } else { time = 0; look = session.mates?.mark ?? null; at = look?.at ?? null; }
    }
  }
  const t = at && view.project(...at);
  const low = drone.batteryOn && drone.charge < 0.2, high = session.kind === 'free' && store.settings.rules && agl > 110;
  const warn = drone.charging ? `Charging ${Math.round(drone.charge * 100)}%` : session.kind === 'free' && session.cup?.flight.waiting ? '' : clock < messageUntil ? message : drone.crashed ? '' : horn ? `Look out: ${horn}!` : high ? (agl > 120 ? 'Above 120 m: yellow airspace in India' : 'Close to the 120 m limit') : low ? (drone.charge <= 0 ? 'Battery empty' : 'Low battery: land soon')
    : session.kind === 'free' && !drone.armed && drone.onGround && !session.mates?.room.waiting ? speak(input.source === 'touch' ? '{Arm}, then {t+}' : '{Arm}', hands()) : '';
  const startAt = session.kind === 'free' ? session.fly.map.start.at : [0, 0, 0];
  const f = headingVec(drone.heading), gx = goal ? goal.at[0] - p.x : 0, gz = goal ? goal.at[2] - p.z : 0;
  const quiz = session.kind === 'lesson' && session.runner.step.kind === 'quiz';
  if (input.source === 'touch') { showTouchHint(hint); if (session.kind === 'lesson' && session.demo) showDemoSticks(sticks); }
  if (quiz) return hud.clear();
  hud.draw({ finder: playing()?.finder, down: downBox(), plan, focus, map: goal && !drone.onGround && !blind() ? { right: -gx * f.z + gz * f.x, ahead: gx * f.x + gz * f.z, r: goal.r, up: goal.at[1] - p.y, tall: goal.tall, ok: session.kind === 'lesson' && session.runner.ok } : null, keyboard: input.source === 'keyboard', touch: input.source === 'touch', drone, sticks, hint, stickMode: store.settings.stickMode, fpv: camera === 'fpv' && !blind(), gauge: camera !== 'fpv' && !blind() && store.settings.guides, cross: CROSS[store.settings.cross] ?? CROSS.white, tilt, fov: drone.spec.gimbal ? view.camera.fov : store.settings.fov, target: at && t && !blind() ? { ...t, quiet, label: name ?? look?.name, color: look?.color, dist: Math.hypot(at[0] - p.x, at[1] - p.y, at[2] - p.z) } : null, clear, above: p.y - FOOT - heightAt(startAt[0], startAt[2]), time, extra, warn, home: session.kind === 'free' ? Math.hypot(p.x - session.fly.map.start.at[0], p.z - session.fly.map.start.at[2]) : Math.hypot(p.x, p.z) });
}

// Window for the browser tests. `skip` lets the demo pilot fly some seconds of the current lesson at once.
const helper = { run: null as LessonRunner | FreeFlight | null, pilot: new DemoPilot(), laps: null as LapPilot | null };
function skip(seconds: number, pace = 5) {
  if (session.kind === 'free' && session.fly.laps) {
    const f = session.fly; if (helper.run !== f) { helper.run = f; helper.laps = new LapPilot(f.map, drone); }
    helper.laps!.pace = pace;
    for (let i = 0; i < seconds / STEP && !paused && !session.cup?.flight.result; i++) f.tick(helper.laps!.fly(f.laps!.gate));
    finishCup();
  }
  if (session.kind !== 'lesson') return;
  const r = session.runner; if (helper.run !== r) { helper.run = r; helper.pilot = new DemoPilot(); }
  for (let i = 0; i < seconds / STEP && !r.done; i++) flyDemo(session.demo ?? helper.pilot, r);
}
if (params.has('test')) Object.assign(window, { __fpv: { missing, say: tr, tracks: builtIns().map((c) => c.name), jobs: ACTIVITIES.map((l) => l.title), modes: MODES.map((m) => m.title), mode: () => playing(), behind: () => { showBehind(); return { key: behind, drawn }; }, drone, input, view, draw, skip, friends, fly: tick, builder: () => race.builder, missions, state: () => ({ kind: session.kind, paused, tab, camera, race: session.kind === 'free' && session.fly.laps ? { id: session.fly.course!.id, gates: session.fly.laps.gates.length, map: session.fly.map.id, gate: session.fly.laps.gate, last: session.fly.laps.last, ahead: session.fly.ahead, cup: session.cup?.flight.time, passes: session.cup?.flight.passes ?? session.mates?.room.passes ?? null, ghost: session.fly.ghost?.time ?? null, seen: rival.root.visible, going: session.fly.laps.start !== null } : null, runner: session.kind === 'free' ? null : { time: session.runner.time, par: session.runner.lesson.par, index: session.runner.index, gate: session.runner.gateIndex, done: session.runner.done, crashes: session.runner.crashes, stars: session.runner.stars, step: session.runner.step.kind, hold: session.runner.hold, retries: session.runner.retries, coach: session.runner.coach, blind: session.runner.blind, status: session.runner.status } }) } });

// The browser tests never ask a public server. They can name one of their own.
if (params.has('test')) friends.stun = params.has('stun') ? [`stun:${params.get('stun')}`] : [];
restoreLog(); openMenu('lessons'); fromLink(); startOffline(() => session.kind !== 'menu');
requestAnimationFrame(frame);
