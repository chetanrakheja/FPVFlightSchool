import { Quaternion, Vector3 } from 'three';
import { cleanNick } from './code';
import { Smooth } from './smooth';
import { TAG, TagGame, timeOf } from './tag';
import { Allowance, MOST, newer, planText, readDown, readSpot, readUp, spotBytes, stateText, VERSION, type Down, type Person, type Phase, type Plan, type State, type Tag, type Up } from './wire';

/** One connection, whatever carries it. */
export interface Link { text(s: string): void; fast(b: Uint8Array<ArrayBuffer>): void; close(): void }
export type RoomEvent = { t: 'change' } | { t: 'plan' } | { t: 'go' } | { t: 'results' } | { t: 'back' } | /** Somebody else is "it" now. `from` is null when that pilot left. */ { t: 'tag'; it: number; from: number | null } | { t: 'note'; what: 'joined' | 'left' | 'lost'; name: string } | { t: 'end'; why: 'full' | 'version' | 'end' | 'noise' | 'lost' | 'left' };

/** Milliseconds: from Start to the start, without a word before somebody counts as gone, and to finish after the first one has. */
export const COUNT = 5000, WEAK = 3500, GONE = 12000, FINISH = 120000, SAY_HI = 10000;

/** Gates to pass in a race: each lap, and gate 1 once more at the end. */
export const total = (p: Plan) => (p.course ? p.course.gates.length * p.laps + 1 : 0);
export const finished = (p: Person, plan: Plan) => plan.mode === 'race' && p.passes >= total(plan);
/** First is whoever has passed most gates; with the same number, whoever got there first. */
export const places = (l: Person[]) => [...l].sort((a, b) => b.passes - a.passes || a.at - b.at || a.id - b.id);

/** What every pilot in a room can see and do. The host keeps the real one; friends keep a copy. */
export abstract class Room {
  me = 0; phase: Phase = 'room'; round = 0; people: Person[] = [];
  plan: Plan;
  /** When this race starts and when it closes, on our own clock. */
  goAt = 0; closesAt: number | null = null;
  over = false;
  /** Gates we have passed ourselves. */
  passes = 0;
  /** The game of tag as the host last told it, and when that was. */
  tag: Tag | null = null; protected tagAt = 0;
  readonly seen = new Map<number, { path: Smooth; crashed: boolean }>();
  private seq = 0;
  protected readonly p = new Vector3(); protected readonly q = new Quaternion();
  constructor(plan: Plan, protected readonly emit: (e: RoomEvent) => void, protected readonly clock: () => number) { this.plan = plan; }
  get self(): Person | undefined { return this.people.find((p) => p.id === this.me); }
  get others() { return this.people.filter((p) => p.id !== this.me); }
  get host() { return this.me === 0; }
  /** The drones stand still until the start. */
  get waiting() { return this.phase === 'fly' && this.plan.mode !== 'free' && this.clock() < this.goAt; }
  /** Milliseconds this pilot has been "it". Stands still when the game is over. */
  itTime(id: number) { return this.tag ? timeOf(this.tag, id, this.tagPassed) : 0; }
  get tagPassed() { return this.phase === 'fly' ? Math.max(0, Math.min(this.clock(), this.closesAt ?? Infinity) - Math.max(this.tagAt, this.goAt + TAG.start)) : 0; }

  protected place(d: unknown, from: number | null): Uint8Array<ArrayBuffer> | null {
    const s = readSpot(d, this.plan.map, this.p, this.q); if (!s) return null;
    const id = from ?? s.id; if (id === this.me || !this.people.some((x) => x.id === id)) return null;
    let v = this.seen.get(id); if (!v) this.seen.set(id, (v = { path: new Smooth(), crashed: false }));
    v.path.add(s.seq, s.time, this.p, this.q, this.clock()); v.crashed = s.crashed;
    return spotBytes({ ...s, id }, this.p, this.q);
  }
  /** Tell the others where our drone is. */
  here(p: Vector3, q: Quaternion, crashed: boolean) { if (!this.over) this.spread(spotBytes({ id: this.me, seq: (this.seq = (this.seq + 1) & 0xffff), time: this.clock() >>> 0, crashed }, p, q)); }
  /** We flew through the next gate. */
  pass() { const at = Math.round(this.clock() - this.goAt); if (this.over || this.phase !== 'fly' || this.plan.mode !== 'race' || at < 0 || this.passes >= total(this.plan)) return; this.passed(++this.passes, at); }
  protected begin(round: number, wait: number) { this.round = round; this.goAt = this.clock() + wait; this.closesAt = null; this.passes = 0; this.phase = 'fly'; for (const v of this.seen.values()) v.path.clear(); }

  protected abstract spread(b: Uint8Array<ArrayBuffer>): void;
  protected abstract passed(n: number, at: number): void;
  abstract mine(o: Partial<Pick<Person, 'ready' | 'flying' | 'drone'>>): void;
  abstract tick(): void;
  abstract leave(): void;
}

interface Peer { link: Link; id: number; person: Person | null; since: number; heard: number; lag: number; asked: { k: number; at: number } | null; talk: Allowance; moves: Allowance; seq: number | null; /** Knows the game of tag. */ tag: boolean }

export class HostRoom extends Room {
  private readonly peers = new Map<Link, Peer>();
  private game: TagGame | null = null; /** Our own places, late in the same way as those of friends, so that distances are fair. */ private readonly own = new Smooth(); private told = 0; private down = false;
  private k = 0; private pinged = -Infinity; private stale = false;
  constructor(name: string, drone: string, plan: Plan, emit: (e: RoomEvent) => void, clock: () => number = () => performance.now(), private readonly random: () => number = Math.random) {
    super(plan, emit, clock); this.people = [{ id: 0, name: cleanNick(name), drone, ready: true, flying: false, weak: false, passes: 0, at: 0 }];
  }
  get full() { return this.peers.size >= MOST - 1; }
  /** Everybody else is ready, and there is somebody. */
  get canStart() { return this.phase !== 'fly' && this.others.length > 0 && this.others.every((p) => p.ready) && !this.behind.length; }
  /** Friends whose version of the game cannot fly this plan. */
  get behind() { return this.plan.mode === 'tag' ? [...this.peers.values()].filter((p) => p.person && !p.tag).map((p) => p.person!.name) : []; }
  /** An older version does not know tag and would skip the plan. It hears of a free flight on the same map instead. */
  private planFor(p: Peer) { return planText(this.plan.mode === 'tag' && !p.tag ? { ...this.plan, mode: 'free' } : this.plan); }

  add(link: Link): boolean {
    const id = [1, 2, 3].find((i) => ![...this.peers.values()].some((p) => p.id === i)); if (!id) { this.tell(link, { t: 'bye', why: 'full' }); link.close(); return false; }
    const now = this.clock(); this.peers.set(link, { link, id, person: null, since: now, heard: now, lag: 0, asked: null, talk: new Allowance(20, 60), moves: new Allowance(35, 60), seq: null, tag: false }); return true;
  }
  text(link: Link, data: unknown) {
    const p = this.peers.get(link), now = this.clock(); if (!p) return;
    if (!p.talk.take(now)) { if (p.talk.refused > 200) this.drop(p, 'noise'); return; }
    const m = readUp(data); if (!m) return; p.heard = now;
    if (!p.person) {
      if (m.t !== 'hi') return; if (m.v !== VERSION) return this.drop(p, 'version');
      let name = m.name; for (let i = 2; this.people.some((x) => x.name === name); i++) name = `${[...m.name].slice(0, 10).join('')} ${i}`;
      p.tag = !!m.tag; p.person = { id: p.id, name, drone: m.drone, ready: false, flying: false, weak: false, passes: 0, at: 0 }; this.people.push(p.person); this.people.sort((a, b) => a.id - b.id);
      this.tell(link, { t: 'welcome', v: VERSION, id: p.id }); link.text(this.planFor(p)); this.note('joined', name, p.id); this.sync(); return;
    }
    const me = p.person;
    // What a friend said about flying before this round began no longer counts.
    if (m.t === 'me') { me.drone = m.drone; if (m.round === this.round) me.ready = m.ready; if (m.round === this.round && me.flying !== m.flying) { me.flying = m.flying && this.phase === 'fly' && (this.plan.mode === 'free' || me.flying); if (!me.flying) this.quit(me.id, false); this.check(); } this.stale = true; }
    // The next gate only, not before the one before it, and not at a time that has not come yet.
    if (m.t === 'pass' && this.phase === 'fly' && this.plan.mode === 'race' && me.flying && m.round === this.round && m.n === me.passes + 1 && m.n <= total(this.plan) && m.at >= me.at && m.at <= now - this.goAt + 1500 && m.at >= now - this.goAt - 15000) this.score(me, m.at);
    if (m.t === 'pong' && p.asked?.k === m.k) { p.lag = Math.min(1500, now - p.asked.at); p.asked = null; }
    if (m.t === 'bye') this.drop(p, null, 'left');
  }
  fast(link: Link, data: unknown) {
    const p = this.peers.get(link), now = this.clock(); if (!p?.person || !p.moves.take(now)) return;
    const b = this.place(data, p.id); if (!b) return; p.heard = now;
    const seq = (b[2] << 8) + b[3]; if (p.seq !== null && !newer(seq, p.seq)) return; p.seq = seq;
    for (const o of this.peers.values()) if (o !== p && o.person) o.link.fast(b);
    this.judge();
  }
  override here(p: Vector3, q: Quaternion, crashed: boolean) { super.here(p, q, crashed); if (!this.game) return; const now = this.clock(); this.down = crashed; this.own.add(++this.told & 0xffff, now, p, q, now); this.judge(); }
  private judge() {
    const g = this.game, from = g?.it; if (!g || this.phase !== 'fly') return; const now = this.clock();
    if (g.judge(now, this.people, (id, out) => { const s = id === 0 ? this.own : this.seen.get(id)?.path; return s && !(id === 0 ? this.down : this.seen.get(id)?.crashed) && s.at(now, out, this.q) ? s.quiet(now) : null; })) { this.sync(); this.emit({ t: 'tag', it: g.it, from: from! }); }
  }
  /** A pilot is out of the game of tag. Was it "it", somebody else takes over, and with one pilot left the game is over. */
  private quit(id: number, gone: boolean) {
    const g = this.game; if (!g || this.phase !== 'fly') return; const was = g.it; g.leave(id, this.clock(), gone);
    if (g.it !== was && g.playing.length > 1) { this.sync(); this.emit({ t: 'tag', it: g.it, from: null }); }
  }
  /** The connection itself broke. */
  closed(link: Link) { const p = this.peers.get(link); if (p) this.drop(p, null, 'lost'); }

  setPlan(plan: Plan) { if (this.phase === 'fly') return; this.plan = plan; for (const p of this.others) p.ready = false; for (const p of this.peers.values()) if (p.person) p.link.text(this.planFor(p)); this.emit({ t: 'plan' }); this.sync(); }
  start(): boolean {
    if (!this.canStart) return false;
    this.begin(this.round + 1, this.plan.mode === 'free' ? 0 : COUNT);
    for (const p of this.people) Object.assign(p, { flying: true, passes: 0, at: 0, ready: p.id === 0 });
    this.game = null; this.tag = null; this.own.clear();
    if (this.plan.mode === 'tag') { this.closesAt = this.goAt + this.plan.laps * 60000; this.game = new TagGame(this.people.map((p) => p.id), this.goAt, this.random(), this.closesAt); }
    for (const p of this.peers.values()) if (p.person) this.tell(p.link, { t: 'go', round: this.round, wait: Math.max(0, Math.round(this.goAt - this.clock() - p.lag / 2)) });
    this.sync();
    this.emit({ t: 'go' }); return true;
  }
  /** Everybody goes back to the room. */
  gather() { this.game = this.tag = null; this.phase = 'room'; this.closesAt = null; for (const p of this.people) { p.flying = false; p.ready = p.id === 0; } this.sync(); this.emit({ t: 'back' }); }
  mine(o: Partial<Person>) { const me = this.self!; Object.assign(me, o); if (o.flying && (this.phase !== 'fly' || this.plan.mode !== 'free')) me.flying = false; if (o.flying === false) this.quit(0, false); this.check(); this.sync(); }
  leave() { if (this.over) return; this.over = true; for (const p of this.peers.values()) { this.tell(p.link, { t: 'bye', why: 'end' }); p.link.close(); } this.peers.clear(); this.emit({ t: 'end', why: 'left' }); }

  tick() {
    if (this.over) return; const now = this.clock();
    if (now - this.pinged > 1000) { this.pinged = now; this.k++; for (const p of this.peers.values()) { this.tell(p.link, { t: 'ping', k: this.k }); p.asked ??= { k: this.k, at: now }; if (now - p.asked.at > 4000) p.asked = { k: this.k, at: now }; } }
    for (const p of [...this.peers.values()]) {
      if (now - p.heard > GONE || (!p.person && now - p.since > SAY_HI)) { this.drop(p, null, 'lost'); continue; }
      const weak = now - p.heard > WEAK; if (p.person && p.person.weak !== weak) { p.person.weak = weak; this.stale = true; }
    }
    this.judge(); if (this.closesAt !== null && now >= this.closesAt) this.finish();
    if (this.stale || (this.game && this.phase === 'fly')) this.sync();
  }

  protected spread(b: Uint8Array<ArrayBuffer>) { for (const p of this.peers.values()) if (p.person) p.link.fast(b); }
  protected passed(_n: number, at: number) { this.score(this.self!, at); }
  private score(p: Person, at: number) { p.passes++; p.at = at; if (finished(p, this.plan) && this.closesAt === null) this.closesAt = this.clock() + FINISH; this.check(); this.sync(); }
  /** A race is over when nobody is still on the way. */
  private check() { if (this.phase === 'fly' && this.plan.mode === 'race' && !this.people.some((p) => p.flying && !finished(p, this.plan))) this.finish(); if (this.phase === 'fly' && this.game && this.game.playing.length < 2) this.finish(); }
  private finish() { this.game?.count(this.clock()); this.phase = 'results'; this.closesAt = null; for (const p of this.people) { p.flying = false; p.ready = p.id === 0; } this.sync(); this.emit({ t: 'results' }); }
  private drop(p: Peer, why: 'version' | 'noise' | null, what: 'left' | 'lost' = 'lost') {
    if (why) this.tell(p.link, { t: 'bye', why }); this.peers.delete(p.link); this.seen.delete(p.id); p.link.close(); if (!p.person) { this.emit({ t: 'change' }); return; }
    this.people = this.people.filter((x) => x !== p.person); this.note(what, p.person.name, -1); this.quit(p.id, true); this.check(); this.sync();
  }
  private note(what: 'joined' | 'left' | 'lost', name: string, not: number) { for (const p of this.peers.values()) if (p.person && p.id !== not) this.tell(p.link, { t: 'note', what, name }); this.emit({ t: 'note', what, name }); }
  private sync() {
    this.stale = false; const now = this.clock(); if (this.game) { this.game.count(now); this.tag = this.game.state(now); this.tagAt = now; }
    const s: State = { ...(this.tag ? { tag: this.tag } : {}), phase: this.phase, round: this.round, closes: this.closesAt === null ? null : Math.max(0, Math.round(this.closesAt - this.clock())), people: this.people }, t = stateText(s);
    for (const p of this.peers.values()) if (p.person) p.link.text(t); this.emit({ t: 'change' });
  }
  private tell(l: Link, m: Down) { l.text(JSON.stringify(m)); }
}

export class GuestRoom extends Room {
  welcome = false;
  private heard: number; private readonly talk = new Allowance(80, 160); private readonly moves = new Allowance(110, 160);
  private wish: Pick<Person, 'ready' | 'flying' | 'drone'>;
  constructor(private readonly link: Link, name: string, drone: string, plan: Plan, emit: (e: RoomEvent) => void, clock: () => number = () => performance.now()) {
    super(plan, emit, clock); this.me = -1; this.heard = clock(); this.wish = { ready: false, flying: false, drone }; this.say({ t: 'hi', v: VERSION, name: cleanNick(name), drone, tag: true });
  }
  text(data: unknown) {
    const now = this.clock(); if (this.over || !this.talk.take(now)) return; const m = readDown(data); if (!m) return; this.heard = now;
    if (m.t === 'bye') return this.end(m.why);
    if (m.t === 'ping') return this.say({ t: 'pong', k: m.k });
    if (m.t === 'welcome') { if (!this.welcome) { this.welcome = true; this.me = m.id; } return; }
    if (!this.welcome) return;
    if (m.t === 'plan') { this.plan = m.plan; this.wish.ready = false; this.emit({ t: 'plan' }); }
    if (m.t === 'note') this.emit(m);
    if (m.t === 'go') { this.tag = null; this.begin(m.round, m.wait); this.wish = { ...this.wish, ready: false, flying: true }; this.emit({ t: 'go' }); }
    if (m.t === 'state') {
      const was = this.phase, s = m.state; this.people = s.people; for (const id of this.seen.keys()) if (!s.people.some((p) => p.id === id)) this.seen.delete(id);
      this.phase = s.phase; this.round = s.round; this.closesAt = s.closes === null ? null : now + s.closes;
      const before = this.tag; this.tag = s.tag ?? null; this.tagAt = now;
      if (was === 'fly' && s.phase !== 'fly') { this.wish = { ...this.wish, ready: false, flying: false }; this.emit({ t: s.phase === 'results' ? 'results' : 'back' }); }
      if (before && s.tag && was === 'fly' && s.phase === 'fly' && before.it !== s.tag.it) this.emit({ t: 'tag', it: s.tag.it, from: s.tag.out.includes(before.it) || !s.people.some((p) => p.id === before.it) ? null : before.it });
      this.emit({ t: 'change' });
    }
  }
  fast(data: unknown) { if (!this.over && this.welcome && this.moves.take(this.clock())) { if (this.place(data, null)) this.heard = this.clock(); } }
  closed() { this.end('lost'); }
  mine(o: Partial<Pick<Person, 'ready' | 'flying' | 'drone'>>) { if (this.over) return; Object.assign(this.wish, o); const s = this.self; if (s) Object.assign(s, o); this.say({ t: 'me', round: this.round, ...this.wish }); this.emit({ t: 'change' }); }
  tick() { if (!this.over && this.clock() - this.heard > GONE) this.end('lost'); }
  leave() { if (this.over) return; this.say({ t: 'bye' }); this.end('left'); }
  protected spread(b: Uint8Array<ArrayBuffer>) { this.link.fast(b); }
  protected passed(n: number, at: number) { this.say({ t: 'pass', round: this.round, n, at }); }
  private end(why: 'full' | 'version' | 'end' | 'noise' | 'lost' | 'left') { if (this.over) return; this.over = true; this.people = this.people.filter((p) => p.id === this.me); this.seen.clear(); this.link.close(); this.emit({ t: 'end', why }); }
  private say(m: Up) { this.link.text(JSON.stringify(m.t === 'hi' ? { ...m, tag: 1 } : m)); }
}
