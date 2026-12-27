import { t as tr } from '../lang';
import { cleanNick, inviteLink, NAME, read, replyCode, type Signal } from '../friends/code';
import { tagPlaces } from '../friends/tag';
import { finished, GuestRoom, HostRoom, places, type Room, type RoomEvent } from '../friends/room';
import { STUN, Wire } from '../friends/rtc';
import { LAPS, MOST, type Person, type Plan } from '../friends/wire';
import { builtIns, cleanCourse, suits, type Course } from '../race/course';
import { courses, today } from '../race/records';
import { courseFrom, courseText } from '../race/share';
import { DRONES, type FlightMode } from '../sim/drone';
import { getMap, MAP_IDS, type MapId } from '../sim/maps';
import { save, store } from '../store';
import { passOn } from './copy';
import { h, setText, setMark, asIs, textOf } from './dom';
import { needsNet } from './offline';
import { coursePicture } from './plan';

type Kid = Node | string | false | null | undefined;
export interface FriendsHost {
  shell(...kids: Kid[]): void; field(name: string, help: string, control: Node): HTMLElement;
  modal(...kids: Kid[]): void; close(): void;
  /** Back to the Race page. */
  home(): void;
  fly(plan: Plan, o: { drone: string; mode: FlightMode }): void;
  /** Is a flight with friends on the screen? */
  flying(): boolean;
  /** Go to the menu, on the Race tab, without drawing a page yet. */
  land(): void;
  say(text: string, seconds?: number): void; beep(notes: number[]): void;
}

/** One colour for each place in the room. None of them is the orange or green of a gate. */
export const COLORS = ['#ffe14a', '#ff5fc4', '#7ce8ff', '#c39bff'];
/** The colour of whoever is "it". */
export const IT = '#ff4634';
/** Minutes an invite or a reply is good for, and seconds to wait once both sides have their codes. */
const MINUTES = 10, SECONDS = 30, NICK = 'fpv-school-nick';
const nick = () => { try { return cleanNick(localStorage.getItem(NICK) ?? '', ''); } catch { return ''; } };
const keepNick = (n: string) => { try { localStorage.setItem(NICK, n); } catch { /* private window */ } };
const clockText = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export const raceTime = (ms: number) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`;
export const tagTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const nth = (n: number) => ['1st', '2nd', '3rd', '4th'][n - 1] ?? `${n}th`;
const ENDS = { full: 'This room is full. A room has places for four pilots.', version: 'You have different versions of the simulator. Reload the page on both devices, then try again.', end: 'The host closed the room.', noise: 'The connection was closed because too much was sent.', lost: 'The connection to the host is lost.', left: '' };

const RULE = 'One pilot is "it", and must come close to another one to pass it on. The least time as "it" wins. After a change, there are 3 seconds to get away.';

interface Invite { wire: Wire; id: number; state: 'making' | 'waiting' | 'connecting' | 'failed'; link: string; until: number; why: string }

/** Fly with friends: hosting, joining, the room, and the results. */
export class FriendsPages {
  room: Room | null = null;
  stun = STUN;
  private invite: Invite | null = null; private joining: { wire: Wire; until: number } | null = null;
  private drone = ''; /** Chosen by the pilot, before any place suggested another. */ private own = ''; private note = ''; private typed = ''; private timer = 0;
  private parts: { people: HTMLElement; invite: HTMLElement; plan: HTMLElement; mine: HTMLElement; bar: HTMLElement; note: HTMLElement; title: HTMLElement } | null = null; private results: HTMLElement | null = null;
  constructor(private readonly host: FriendsHost) { addEventListener('pagehide', () => this.room?.leave()); }

  /** For the Race page. */
  card() {
    const r = this.room;
    return h('section', { class: 'module' }, h('h3', {}, 'Fly with friends'), h('p', { class: 'muted' }, r ? `You are in a room with ${r.others.map((p) => p.name).join(', ') || 'nobody else yet'}.` : 'Up to four pilots, each on their own phone or computer. Fly around together, race, or play tag.'), needsNet(),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: () => this.open() }, r ? 'Back to the room' : 'Fly with friends')));
  }
  open() { if (this.room) this.page(); else this.start(); }

  /* ---------------------------------------------------------------- before a room */
  private privacy() {
    return h('div', { class: 'privacy small' }, h('strong', {}, 'Before you connect'), h('ul', { class: 'watch' },
      h('li', {}, 'Your browsers talk to each other directly. We have no server for this, and nothing is recorded.'),
      h('li', {}, 'Friends you connect to can see your network address (IP address). It shows roughly where you are. Only fly with people you know.'),
      h('li', {}, `When you press Host or Join, your browser asks one public server (${STUN[0].split(':')[1]}, a STUN server) for that address. It is not asked before.`),
      h('li', {}, 'On the same Wi-Fi this nearly always works. Some mobile, school and office networks block it.')));
  }
  private nameBox() { return h('input', { type: 'text', class: 'name nick', maxlength: NAME * 2, value: this.typed || nick(), placeholder: 'Short name', 'aria-label': 'Your name in the room', autocomplete: 'off', oninput: (e: Event) => { this.typed = (e.target as HTMLInputElement).value; } }); }
  private takeName(box: HTMLInputElement): string | null { const n = cleanNick(box.value, ''); if (!n) { box.focus(); box.classList.add('missing'); setMark(box, 'placeholder', 'Type a short name first'); return null; } keepNick(n); return n; }

  private start(message = '') {
    this.parts = null; const name = this.nameBox(), link = h('input', { type: 'text', class: 'name', placeholder: 'Paste the invite link here', 'aria-label': 'Invite link', maxlength: 4000, autocomplete: 'off' });
    const open = () => { const s = read(link.value); if (s?.kind === 'invite') this.invited(s); else this.host.modal(h('h2', {}, s ? 'That is a reply code' : 'No invite in this text'), h('p', {}, s ? 'You need the invite link from the host. A reply code is what you send back.' : 'Part of the link may be missing. Ask your friend to send it again, and copy all of it.'), h('button', { class: 'btn go', onclick: () => this.host.close() }, 'OK')); };
    this.host.shell(h('p', { class: 'muted' }, 'Race'), h('h2', {}, 'Fly with friends'), message && h('p', { class: 'warnbox' }, message), needsNet(),
      h('p', {}, 'One of you is the host. The host invites the others, one by one, and chooses what to fly. Only connect with people you know: they can see your network address. Read more at the end of this page.'),
      this.host.field('Your name', `Friends see it over your drone. Up to ${NAME} letters. Use a nickname, not your full name. It is kept on this device.`, name),
      h('h3', {}, 'Host'), h('p', { class: 'muted' }, 'You get a link to send to a friend.'), h('button', { class: 'btn go', onclick: () => { const n = this.takeName(name); if (n) this.begin(n); } }, 'Host a room'),
      h('h3', {}, 'Join'), h('p', { class: 'muted' }, 'Open the link your friend sent you, or paste it here.'), h('div', { class: 'row paste' }, link, h('button', { class: 'btn', onclick: open }, 'Open')),
      this.privacy(), h('button', { class: 'btn', onclick: () => this.host.home() }, 'Back'));
  }

  /** Somebody opened an invite. Nothing is sent anywhere until they press Join. */
  invited(s: Signal) {
    if (this.room && !this.room.over) return this.host.modal(h('h2', {}, 'You are already in a room'), h('p', {}, 'Leave that room first, then open the invite again.'), h('button', { class: 'btn go', onclick: () => { this.host.close(); this.page(); } }, 'OK'));
    this.parts = null; const name = this.nameBox();
    this.host.shell(h('p', { class: 'muted' }, 'Fly with friends'), h('h2', {}, `${s.name} invites you to fly`), needsNet(), h('p', {}, `You will get a reply code to send back. Then you are connected. Only join if you know ${s.name}: friends can see each other's network address.`),
      this.host.field('Your name', `Friends see it over your drone. Up to ${NAME} letters. Use a nickname, not your full name.`, name),
      h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => { const n = this.takeName(name); if (n) void this.join(s, n); } }, 'Join'), h('button', { class: 'btn', onclick: () => this.host.home() }, 'Not now')), this.privacy());
  }
  /** From a link in the address bar or a pasted text. */
  link(text: string) { const s = read(text); if (s?.kind === 'invite') this.invited(s); else if (this.room) this.page(); else this.start('This invite link is not complete. Ask your friend to send it again.'); }

  private help(host: boolean) {
    return h('details', { class: 'small' }, h('summary', {}, 'It does not connect?'), h('ul', { class: 'watch' },
      h('li', {}, 'Both of you must keep this page open. Some phones stop a page in the background, so come back to it after sending the code.'),
      h('li', {}, host ? 'Each link works for one friend, and one time.' : 'Each link works one time. If you reload this page, ask for a new one.'),
      h('li', {}, 'Use the same Wi-Fi, or let one phone share its internet (hotspot) with the other.'), h('li', {}, 'Turn a VPN off. School and office networks often block direct connections.'), h('li', {}, 'Chrome or Edge works best.')));
  }
  private tick(go: () => void) { clearInterval(this.timer); this.timer = window.setInterval(go, 250); go(); }

  private async join(s: Signal, name: string) {
    const page = (...k: Kid[]) => this.host.shell(h('p', { class: 'muted' }, 'Fly with friends'), ...k), back = () => { stop(); this.start(); }, stop = () => { clearInterval(this.timer); if (this.joining === j) this.joining = null; wire.close(); };
    let wire: Wire; try { wire = new Wire(this.stun); } catch { return this.start('This browser cannot connect to others. Try Chrome or Edge.'); }
    const j = (this.joining = { wire, until: performance.now() + MINUTES * 60000 });
    const fail = (title: string, text: string) => { stop(); page(h('h2', {}, title), h('p', {}, text), this.help(false), h('div', { class: 'row mt' }, h('button', { class: 'btn go', onclick: () => this.start() }, 'OK'))); };
    wire.onopen = () => {
      if (this.joining !== j) return; clearInterval(this.timer); this.joining = null;
      const room = new GuestRoom(wire, name, this.pickDrone(), this.firstPlan(), (e) => this.event(room, e)); this.enter(room); wire.ontext = (d) => room.text(d); wire.onfast = (d) => room.fast(d); wire.onclose = () => room.closed();
    };
    page(h('h2', {}, 'Making your reply code'), h('p', {}, 'This takes a few seconds.'), h('button', { class: 'btn', onclick: back }, 'Stop'));
    let code: string; try { code = replyCode(await wire.answer(s, name)); } catch (e) { if (this.joining !== j) return; return fail('No connection', (e as Error).message === 'no network' ? 'This device seems to be offline. Connect to Wi-Fi or mobile data, then open the invite again.' : 'Your browser could not use this invite. Ask for a new one, or try Chrome or Edge.'); }
    if (this.joining !== j) return;
    const { box, buttons } = passOn(code, { label: 'Your reply code', copy: 'Copy code', share: { title: 'Reply code', text: code } }), left = h('b');
    page(h('h2', {}, `Send this code to ${s.name}`), h('ol', { class: 'steps' },
      h('li', {}, h('p', {}, 'Copy the reply code and send it back in the same chat.'), box, h('div', { class: 'row' }, ...buttons)),
      h('li', {}, h('p', {}, `${s.name} pastes it.`)), h('li', {}, h('p', {}, 'Come back to this page. The room opens here by itself.'))),
      h('p', { class: 'wait' }, h('i', { class: 'spin' }), h('span', {}, `Waiting for ${s.name}. Time left: `, left)), this.help(false), h('button', { class: 'btn', onclick: back }, 'Stop'));
    this.tick(() => { const ms = j.until - performance.now(); setText(left, clockText(Math.max(0, ms))); if (ms <= 0) fail('Time is up', `${s.name} did not paste the code in ${MINUTES} minutes. Ask for a new invite link and try again.`); });
  }

  /* ---------------------------------------------------------------- the room */
  private firstPlan(): Plan { return { mode: 'free', map: 'field', course: null, laps: 1 }; }
  private pickDrone() { this.own ||= Object.hasOwn(DRONES, store.free.drone) ? store.free.drone : 'trainer'; return (this.drone ||= this.own); }
  private begin(name: string) { const room: HostRoom = new HostRoom(name, this.pickDrone(), this.firstPlan(), (e) => this.event(room, e)); this.enter(room); void this.newInvite(); }
  private beat = 0;
  private enter(r: Room) { this.room = r; this.note = ''; clearInterval(this.beat); this.beat = window.setInterval(() => r.tick(), 400); this.page(); }

  private async newInvite() {
    const room = this.room; if (!(room instanceof HostRoom) || room.over) return; this.dropInvite();
    let wire: Wire; try { wire = new Wire(this.stun); } catch { this.note = 'This browser cannot connect to others. Try Chrome or Edge.'; return this.refresh(); }
    const v: Invite = (this.invite = { wire, id: crypto.getRandomValues(new Uint16Array(1))[0], state: 'making', link: '', until: 0, why: '' }); this.showInvite();
    wire.onopen = () => {
      if (room.over || !room.add(wire)) return; wire.ontext = (d) => room.text(wire, d); wire.onfast = (d) => room.fast(wire, d); wire.onclose = () => room.closed(wire);
      if (this.invite === v) { this.invite = null; clearInterval(this.timer); this.showInvite(); }
    };
    try { v.link = inviteLink(await wire.invite(v.id, room.self!.name), location.href); v.state = 'waiting'; v.until = performance.now() + MINUTES * 60000; }
    catch { v.state = 'failed'; v.why = 'This device seems to be offline. Connect to Wi-Fi or mobile data and try again.'; }
    if (this.invite === v) this.showInvite();
  }
  private dropInvite() { this.invite?.wire.close(); this.invite = null; clearInterval(this.timer); }
  private async paste(text: string, said: HTMLElement, quiet: boolean) {
    const v = this.invite, s = read(text); if (!v || v.state !== 'waiting') return; const tell = (t: string) => { if (!quiet || s) setText(said, t); };
    if (!s) return tell(text.trim() ? 'This is not a complete reply code. Copy all of it. It starts with FPV-.' : 'Paste the reply code first.');
    if (s.kind === 'invite') return tell('That is an invite link. You need the reply code your friend sends back.');
    if (s.id !== v.id) return tell('This reply belongs to an older invite. Send your friend the link above, and use the new reply.');
    v.state = 'connecting'; v.until = performance.now() + SECONDS * 1000; v.why = s.name; this.showInvite();
    try { await v.wire.accept(s); } catch { v.state = 'failed'; v.why = 'Your browser could not use this reply.'; if (this.invite === v) this.showInvite(); }
  }

  private showInvite() {
    const el = this.parts?.invite, r = this.room, v = this.invite; if (!el) return; clearInterval(this.timer);
    if (!(r instanceof HostRoom)) { el.replaceChildren(); return; }
    const title = h('h3', {}, 'Invite a friend'), again = h('button', { class: 'btn go', onclick: () => void this.newInvite() }, v ? 'Make a new link' : r.others.length ? 'Invite one more friend' : 'Make an invite link');
    if (!v) { el.replaceChildren(...(r.full ? [] : [title, h('p', { class: 'muted' }, `Room for ${MOST - 1 - r.others.length} more. Each friend needs their own link.`), again])); return; }
    if (v.state === 'making') { el.replaceChildren(title, h('p', { class: 'wait' }, h('i', { class: 'spin' }), 'Making a link. This takes a few seconds.')); return; }
    if (v.state === 'failed') { el.replaceChildren(title, h('p', { class: 'warnbox' }, v.why), h('p', {}, 'Make a new link and send it. Your friend then sends a new reply code.'), this.help(true), h('div', { class: 'row mt' }, again)); return; }
    if (v.state === 'connecting') {
      el.replaceChildren(title, h('p', { class: 'wait' }, h('i', { class: 'spin' }), `Connecting to ${v.why}. This can take half a minute.`));
      this.tick(() => { if (this.invite === v && performance.now() > v.until) { v.wire.close(); v.state = 'failed'; v.why = `No connection to ${v.why}. One of your networks may block it, or your friend closed the page.`; this.showInvite(); } }); return;
    }
    const { box, buttons } = passOn(v.link, { label: 'Invite link', copy: 'Copy link', share: { title: 'FPV Flight School', text: `Fly with me! Open this link, press Join, and send me the code you get:`, url: v.link } });
    const said = h('p', { class: 'said', role: 'status' }), code = h('input', { type: 'text', class: 'name', placeholder: 'FPV-...', 'aria-label': 'Reply code from your friend', maxlength: 4000, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: () => void this.paste(code.value, said, true), onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') void this.paste(code.value, said, false); } }), left = h('b');
    el.replaceChildren(title, h('ol', { class: 'steps' },
      h('li', {}, h('p', {}, 'Send this link to one friend, for example in a chat.'), box, h('div', { class: 'row' }, ...buttons)),
      h('li', {}, h('p', {}, 'Your friend opens it, presses Join, and sends you a reply code.')),
      h('li', {}, h('p', {}, 'Come back here and paste the reply code.'), h('div', { class: 'row paste' }, code, h('button', { class: 'btn go', onclick: () => void this.paste(code.value, said, false) }, 'Connect')), said)),
      h('p', { class: 'small muted' }, 'Keep this page open. The link works for one friend. Time left: ', left), this.help(true), h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => { this.dropInvite(); this.showInvite(); } }, 'Stop this invite')));
    this.tick(() => { const ms = v.until - performance.now(); setText(left, clockText(Math.max(0, ms))); if (ms <= 0) { v.wire.close(); v.state = 'failed'; v.why = `Time is up. The link was good for ${MINUTES} minutes.`; this.showInvite(); } });
  }

  page() {
    const r = this.room; if (!r) return this.start();
    const div = (c = '') => h('section', { class: c }), p = (this.parts = { people: div(), invite: div('module'), plan: div('module'), mine: div('module'), bar: h('div', { class: 'launch' }), note: h('div', { role: 'status' }), title: h('h2') });
    this.host.shell(h('p', { class: 'muted' }, 'Fly with friends'), p.title, p.note, p.people, p.invite, p.plan, p.mine, h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => this.leave() }, r.host ? 'Close the room' : 'Leave the room')));
    p.bar.setAttribute('data-room', ''); p.people.closest('.panel')!.append(p.bar); this.keys = {}; this.showInvite(); this.refresh();
  }
  private leave() { const r = this.room; if (r?.host && r.others.length && !confirm(tr('Close the room for everybody?'))) return; this.dropInvite(); r?.leave(); this.room = null; clearInterval(this.beat); this.start(); }
  private keys: Record<string, string> = {};
  /** Draw again only what changed, so that nobody loses what they are typing. */
  private part(name: 'title' | 'people' | 'plan' | 'mine' | 'bar' | 'note', key: unknown, make: () => Kid[]) { const k = JSON.stringify(key); if (this.keys[name] === k) return; this.keys[name] = k; this.parts![name].replaceChildren(...make().filter((x): x is Node | string => !!x).map((x) => (typeof x === 'string' ? textOf(x) : x))); }

  private row(p: Person, r: Room) {
    const what = p.id === 0 && p.id === r.me ? 'Host, you' : p.id === 0 ? 'Host' : p.id === r.me ? 'You' : '', now = p.weak ? 'Bad connection' : p.flying ? 'Flying' : p.id === 0 ? '' : p.ready ? 'Ready' : 'Not ready';
    return h('div', { class: 'person' }, h('i', { style: `background:${COLORS[p.id]}` }), h('span', {}, h('b', {}, asIs(p.name)), ' ', h('small', {}, [what, DRONES[p.drone].name].filter(Boolean).join(', '))), h('em', { class: p.weak ? 'bad' : p.ready ? 'ok' : '' }, now));
  }
  private refresh() {
    const r = this.room; if (this.results?.isConnected) this.showResults(); if (!r || !this.parts?.people.isConnected) return;
    const owner = r.people.find((x) => x.id === 0)?.name; this.part('title', [owner, r.me], () => [r.host ? 'Your room' : owner ? `${owner}'s room` : 'Opening the room']);
    this.part('note', this.note, () => [this.note && h('p', { class: 'warnbox' }, this.note)]);
    this.part('people', [r.people, r.me], () => r.people.map((p) => this.row(p, r)));
    const plan = r.plan, busy = r.phase === 'fly';
    this.part('plan', [plan.mode, plan.map, plan.course?.id, plan.laps, busy], () => this.planPart(r, busy));
    this.part('mine', [this.drone, store.free.mode, plan.mode, plan.map], () => {
      const seg = <T extends string>(now: T, list: [T, string][], set: (v: T) => void) => h('div', { class: 'seg' }, list.map(([v, t]) => h('button', { 'aria-pressed': String(v === now), onclick: () => { set(v); this.refresh(); } }, t))), best = suits(getMap(plan.map));
      return [h('h3', {}, 'Your drone'), this.host.field('Drone', best ? `The ${DRONES[best].name.toLowerCase()} suits this place best.` : DRONES[this.drone].note, seg(this.drone, Object.values(DRONES).map((d) => [d.id, d.name]), (v) => { this.drone = this.own = v; r.mine({ drone: v }); })),
        this.host.field('Mode', { angle: 'Levels itself.', horizon: 'Levels itself, but full stick flips.', acro: 'No levelling at all.' }[store.free.mode], seg<FlightMode>(store.free.mode, [['angle', 'Self-level'], ['horizon', 'Horizon'], ['acro', 'Acro']], (v) => { store.free.mode = v; save(); }))];
    });
    const name = plan.mode === 'race' ? `Race: ${plan.course!.name}` : plan.mode === 'tag' ? `Tag: ${getMap(plan.map).name}` : `Fly freely: ${getMap(plan.map).name}`, self = r.self, btn = (t: string, go: () => void, off = false, cls = 'go') => h('button', { class: `btn ${cls}`, disabled: off, onclick: go }, t);
    const old = r instanceof HostRoom ? r.behind : [];
    this.part('bar', [name, plan.laps, old, r.phase, r.others.map((p) => p.ready), self?.ready, r.over], () => {
      const late = busy && plan.mode === 'free', racing = busy && plan.mode !== 'free', wait = r.others.filter((p) => !p.ready).map((p) => p.name);
      const text = racing ? `${plan.mode === 'tag' ? 'A game' : 'A race'} is on. Wait for the results.` : old.length ? `${old.join(' and ')} ${old.length > 1 ? 'have' : 'has'} an older version, without tag. Reload the page there, or choose something else.` : late ? 'Your friends are flying now.' : r instanceof HostRoom ? (!r.others.length ? 'Invite a friend to start.' : wait.length ? `Waiting for ${wait.join(', ')} to press Ready.` : 'Everybody is ready.') : self?.ready ? 'Waiting for the host to start.' : 'Press Ready when you want to fly.';
      return [h('div', {}, h('b', {}, name), h('span', {}, text)), h('div', { class: 'row' },
        r instanceof HostRoom && busy && btn('End', () => r.gather(), false, ''),
        late ? btn('Fly', () => { r.mine({ flying: true }); this.go(); }) : racing ? null : r instanceof HostRoom ? btn('Start', () => r.start(), !r.canStart) : btn(self?.ready ? 'Not ready' : 'Ready', () => r.mine({ ready: !self?.ready }), false, self?.ready ? '' : 'go'))];
    });
  }
  private planPart(r: Room, busy: boolean): Kid[] {
    const p = r.plan, laps = `${p.laps} ${p.laps === 1 ? 'lap' : 'laps'}`, minutes = `${p.laps} ${p.laps === 1 ? 'minute' : 'minutes'}`;
    if (!(r instanceof HostRoom) || busy) return [h('h3', {}, 'What you fly'), h('p', {}, p.mode === 'race' ? `A race: ${p.course!.name}, ${p.course!.gates.length} gates, ${laps}${p.course!.name === getMap(p.map).name ? '' : `, ${getMap(p.map).name}`}.` : p.mode === 'tag' ? `Tag at ${getMap(p.map).name}, ${minutes}. ${RULE}` : `Free flight together at ${getMap(p.map).name}. No tasks.`), p.course && coursePicture(p.course, 560, 260, 'plan big')];
    const list: Course[] = [today(), ...builtIns(), ...courses()], same = (c: Course) => p.course !== null && courseText(c) === courseText(p.course);
    // Everybody flies the course as it arrives over the line, the host too, so it is the same for all.
    const race = (c: Course) => { const course = cleanCourse(courseFrom(courseText(c))); if (course) r.setPlan({ mode: 'race', map: course.map, course, laps: p.laps }); }, pick = (label: string, options: [string, string, boolean][], set: (i: number) => void) => h('select', { class: 'name', 'aria-label': label, onchange: (e: Event) => set((e.target as HTMLSelectElement).selectedIndex) }, options.map(([v, t, on]) => h('option', { value: v, selected: on }, t)));
    const seg = (options: [string, boolean, () => void][]) => h('div', { class: 'seg' }, options.map(([t, on, go]) => h('button', { 'aria-pressed': String(on), onclick: go }, t)));
    return [h('h3', {}, 'What you fly'),
      this.host.field('Together', p.mode === 'race' ? 'First through all the gates wins. After a crash you go on from your last gate.' : p.mode === 'tag' ? RULE : 'No tasks. Fly where you like. Drones cannot hit each other.', seg([['Fly freely', p.mode === 'free', () => r.setPlan({ ...p, mode: 'free', course: null })], ['Race', p.mode === 'race', () => { if (p.mode !== 'race') race(list[0]); }], ['Tag', p.mode === 'tag', () => r.setPlan({ ...p, mode: 'tag', course: null, laps: p.mode === 'tag' ? p.laps : 3 })]])),
      p.mode !== 'race' ? this.host.field('Place', '', pick('Place', MAP_IDS.map((id) => [id, getMap(id).name, id === p.map]), (i) => r.setPlan({ ...p, map: MAP_IDS[i] as MapId }))) : this.host.field('Course', 'Your own courses are in this list too.', pick('Course', list.map((c, i) => [String(i), `${i ? '' : "Today's course: "}${c.name}${c.name === getMap(c.map).name ? '' : `, ${getMap(c.map).name}`}`, same(c)]), (i) => race(list[i]))),
      p.mode === 'tag' && this.host.field('Minutes', 'In every place you may fly as far as the map goes. A small place makes a fast game.', seg(LAPS.map((n) => [String(n), n === p.laps, () => r.setPlan({ ...p, laps: n })]))),
      p.mode === 'race' && this.host.field('Laps', '', seg(LAPS.map((n) => [String(n), n === p.laps, () => r.setPlan({ ...p, laps: n })]))), p.course && coursePicture(p.course, 560, 260, 'plan big')];
  }

  /* ---------------------------------------------------------------- in flight */
  private go() { this.results = null; this.note = ''; this.host.close(); this.host.fly(this.room!.plan, { drone: this.pickDrone(), mode: store.free.mode }); }
  /** The pilot left the flight, or started something else. */
  landed() { const r = this.room; if (r && !r.over && r.phase === 'fly' && r.self?.flying) r.mine({ flying: false }); }
  busy() { const r = this.room; if (r && !r.host && !r.over && r.self?.ready) r.mine({ ready: false }); }
  /** After Leave in the flight. */
  back() { if (this.room?.over) { this.room = null; clearInterval(this.beat); this.start(this.note); } else this.page(); }

  private event(r: Room, e: RoomEvent) {
    if (this.room !== r && e.t !== 'end') return; const flying = this.host.flying();
    if (e.t === 'change') this.refresh();
    if (e.t === 'plan') { this.pickDrone(); this.drone = suits(getMap(r.plan.map)) ?? this.own; this.note = ''; if (r.self && r.self.drone !== this.drone) r.mine({ drone: this.drone }); this.refresh(); }
    if (e.t === 'go') this.go();
    if (e.t === 'note') { const t = { joined: `${e.name} joined.`, left: `${e.name} left.`, lost: `The connection to ${e.name} is lost.` }[e.what]; this.host.beep(e.what === 'joined' ? [660, 990] : [440, 330]); if (flying) this.host.say(t, 4); this.note = e.what === 'joined' ? '' : t; if (!this.invite) this.showInvite(); this.refresh(); }
    if (e.t === 'tag' && flying) { const me = e.it === r.me, who = r.people.find((p) => p.id === e.it)?.name ?? ''; this.host.beep(me ? [880, 440, 880, 440] : [660, 990]); this.host.say(`${e.from === null ? 'That pilot left. ' : ''}${me ? 'You are "it"! Fly close to somebody.' : e.from === r.me ? `Passed on! ${who} is "it". Get away!` : `${who} is "it" now.`}`, 4); }
    if (e.t === 'results' && flying) this.showResults(true);
    if (e.t === 'back' && flying) { this.host.land(); this.note = r.host ? '' : 'The host brought everybody back to the room.'; this.page(); }
    if (e.t === 'end') {
      clearInterval(this.beat); this.note = ENDS[e.why]; if (e.why === 'left' || this.room !== r) return;
      if (flying) { this.results = null; this.host.say(`${this.note} You can fly on alone.`, 6); this.host.beep([440, 330]); }
      else { const there = this.parts?.people.isConnected; this.room = null; if (there) this.start(this.note); }
    }
  }
  private table: { id: number; name: string; place: number; text: string }[] = [];
  private showResults(first = false) {
    const r = this.room; if (!r) return; const again = r.phase === 'results';
    if (first) this.table = r.plan.mode === 'tag' && r.tag ? tagPlaces(r.people, r.tag).map((p, i) => { const out = r.tag!.out.includes(p.id); return { id: p.id, name: p.name, place: out ? 0 : i + 1, text: out ? 'Left early' : `"it" for ${tagTime(r.itTime(p.id))}` }; })
      : places(r.people).map((p, i) => { const done = finished(p, r.plan); return { id: p.id, name: p.name, place: done ? i + 1 : 0, text: done ? raceTime(p.at) : 'Did not finish' }; });
    if (first || !this.results) { this.results = h('div', {}); this.host.modal(h('h2', {}, 'Results'), this.results); }
    if (!again) return; const wait = r.others.filter((p) => !p.ready).map((p) => p.name), self = r.self;
    this.results.replaceChildren(h('ol', { class: 'places' }, this.table.map((p) => h('li', {}, h('b', {}, p.place ? nth(p.place) : '–'), h('i', { style: `background:${COLORS[p.id]}` }), h('span', {}, `${p.name}${p.id === r.me ? ' (you)' : r.people.some((x) => x.id === p.id && x.name === p.name) ? '' : ' (left)'}`), h('em', {}, p.text)))),
      h('p', { class: 'small muted' }, r.host ? (!r.others.length ? 'Everybody else has left.' : wait.length ? `Waiting for ${wait.join(', ')} to press Ready.` : 'Everybody is ready.') : self?.ready ? 'Waiting for the host to start again.' : r.plan.mode === 'tag' ? 'The least time wins. Press Ready to play again.' : 'Press Ready to race again.'),
      h('div', { class: 'row' }, r instanceof HostRoom ? h('button', { class: 'btn go', disabled: !r.canStart, onclick: () => r.start() }, r.plan.mode === 'tag' ? 'Play again' : 'Race again') : h('button', { class: `btn ${self?.ready ? '' : 'go'}`, onclick: () => r.mine({ ready: !self?.ready }) }, self?.ready ? 'Not ready' : 'Ready'),
        h('button', { class: 'btn', onclick: () => { this.results = null; this.host.land(); this.page(); } }, 'To the room')));
  }
}
