import { contract, droneOf, lessonOf, missionOf, terms, type Contract } from '../career/contracts';
import { begin, buy, canBuy, canFly, canRepair, COSTS, crash, damaged, finish, giveUp, goal, has, ITEMS, levelOf, LEVELS, missing, next, payOf, repair, repairCost, REPAIR, restore, SHOP, type Career, type Item } from '../career/rules';
import { t as tr } from '../lang';
import { DRONES } from '../sim/drone';
import { getMap } from '../sim/maps';
import { save, store } from '../store';
import { h, remade, rich } from '../ui/dom';
import type { Mode, ModeHost, Order } from './types';

const rs = (n: number) => `${n < 0 ? '−' : ''}Rs ${Math.abs(n).toLocaleString('en-IN')}`;
const seed = () => Date.now() % 1e9;
const books = (): Career => restore(store.modes.career, seed());
function keep(s: Career) { store.modes.career = s; save(); }
const top = () => document.querySelector('.scroll')?.scrollTo(0, 0);
/** Short name in a sentence: the trainer, the camera drone. */
const named = (id: string) => (id === 'battery' ? SHOP.battery.name : DRONES[id].name).toLowerCase().replace('5-inch ', '');
const chips = (c: Contract) => { const t = terms(c); return t.length > 0 && h('div', { class: 'terms' }, t.map((x) => h('span', {}, x))); };
const lines = (rows: [string, string][]) => h('ul', { class: 'checks' }, rows.map(([a, b]) => h('li', {}, h('span', {}, a), h('span', {}, b))));

/** What stands between the pilot and this contract, or an empty text. */
function wants(s: Career, c: Contract) {
  const m = missing(s, c), d = droneOf(c); if (m) return `You need the ${named(m)}`;
  return damaged(s, d) ? `Repair the ${named(d)} first` : '';
}

export function careerHome(host: ModeHost, said = '') {
  const s = books(), n = next(s), level = levelOf(s), up = LEVELS[level], from = LEVELS[level - 1].from, want = goal(s);
  const open = (c: Contract) => { contractPage(host, c); top(); };
  const act = (done: boolean, text: string) => { if (done) keep(s); careerHome(host, done ? text : ''); top(); };
  const fix = (id: string) => act(repair(s, id), `The ${named(id)} is repaired.`), get = (id: Item) => act(buy(s, id), `You bought the ${named(id)}.`);
  const short = s.money < repairCost(s, 'trainer');
  const now = n.do === 'fly' ? { text: `Fly for: ${contract(n.id)!.who}`, why: s.flights ? 'This contract pays the most of those you can fly now.' : 'Your first customer is waiting. You can also choose another contract below.', button: 'Open the contract', go: () => open(contract(n.id)!) }
    : n.do === 'buy' ? { text: `Buy the ${named(n.id)}`, why: 'You have the money, and a customer is asking for it.', button: `Buy for ${rs(SHOP[n.id].price)}`, go: () => get(n.id) }
    : { text: `Repair the ${named(n.id)}`, why: short && n.id === 'trainer' ? 'You do not have enough money. The workshop takes what you have, and repairs it anyway.' : 'It has crashed. It cannot fly for a customer like this.', button: short && n.id === 'trainer' ? (s.money ? `Repair for ${rs(s.money)}` : 'Repair for free') : `Repair for ${rs(repairCost(s, n.id))}`, go: () => fix(n.id) };
  const offer = (c: Contract) => {
    const w = wants(s, c);
    return h('button', { class: `offer-card${w ? ' shut' : ''}`, onclick: () => open(c) }, h('span', { class: 'top' }, h('b', {}, missionOf(c).title), h('strong', {}, rs(payOf(s, c)))), h('span', { class: 'who' }, c.who), chips(c), w && h('span', { class: 'need' }, w));
  };
  const drone = (id: string) => h('div', { class: 'gear' }, h('div', {}, h('b', {}, DRONES[id].name), h('span', {}, damaged(s, id) ? `Broken. Repair: ${rs(repairCost(s, id))}` : `Ready. A crash costs ${rs(REPAIR[id])}`)),
    damaged(s, id) && h('button', { class: 'btn', disabled: !canRepair(s, id), 'aria-label': `Repair the ${named(id)}`, onclick: () => fix(id) }, 'Repair'));
  const about = (i: Item) => (i === 'battery' ? 'For long flights with the trainer.' : DRONES[i].note);
  const sale = (i: Item) => h('div', { class: 'gear' }, h('div', {}, h('b', {}, SHOP[i].name), h('span', {}, about(i)), !canBuy(s, i) && h('span', {}, `You still need ${rs(SHOP[i].price - s.money)}`)),
    h('button', { class: 'btn', disabled: !canBuy(s, i), 'aria-label': `Buy the ${named(i)}`, onclick: () => get(i) }, rs(SHOP[i].price)));
  const left = ITEMS.filter((i) => !has(s, i)), later = left.filter((i) => SHOP[i].from > level);
  host.backdrop('village');
  host.shell(h('h2', {}, 'Career'), !s.flights && h('p', {}, 'Build a small drone business. Fly for customers, earn money, and buy better drones.'),
    said && h('p', { class: 'award', role: 'status' }, said),
    h('div', { class: 'rank books' }, h('strong', {}, rs(s.money)), h('span', {}, LEVELS[level - 1].name),
      h('div', { class: 'progress' }, h('i', { style: `width:${up ? ((s.rep - from) / (up.from - from)) * 100 : s.rep}%` })), h('span', {}, up ? `Reputation ${s.rep}. Better customers call at ${up.from}.` : `Reputation ${s.rep} of 100. Every customer knows you.`)),
    h('section', { class: 'next' }, h('p', { class: 'muted' }, 'What to do now'), h('h2', {}, now.text), h('p', {}, now.why), h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: now.go }, now.button))),
    h('h3', {}, 'Contracts'), h('p', { class: 'muted' }, 'Choose one. New ones come after each flight.'), h('div', { class: 'offers' }, s.offers.map((id) => offer(contract(id)!))),
    h('h3', {}, 'Your drones'), ...['trainer', ...ITEMS.filter((i) => i !== 'battery' && has(s, i))].map(drone), has(s, 'battery') && h('div', { class: 'gear' }, h('div', {}, h('b', {}, SHOP.battery.name), h('span', {}, 'Ready for long flights.'))),
    left.length > 0 && h('h3', {}, 'Shop'), want && h('p', { class: 'muted' }, canBuy(s, want) ? `You can buy the ${named(want)} now.` : `Next to save for: the ${named(want)}.`), ...left.filter((i) => !later.includes(i)).map(sale),
    later.length > 0 && h('p', { class: 'muted' }, `Better customers will also ask for: ${later.map(named).join(', ')}.`),
    h('p', { class: 'small muted mt' }, 'Prices, pay and repairs are made up for this game. They are not advice for a real business. Real work with drones in India needs the right papers: see India rules.'),
    h('p', { class: 'small muted' }, 'Nothing else changes: every mission, drone and map stays free to fly.'),
    h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => host.home() }, 'All challenges'), s.flights + s.owned.length + Object.keys(s.damage).length > 0 && h('button', { class: 'link', onclick: () => { if (confirm(tr('Start your career again? Your money, drones and reputation here are lost. Your stars and best times stay.'))) { keep(begin(seed())); careerHome(host, 'A new career begins.'); top(); } } }, 'Start the career again')));
}

function contractPage(host: ModeHost, c: Contract) {
  const s = books(), l = lessonOf(c), base = missionOf(c), d = droneOf(c), w = wants(s, c), m = missing(s, c), pay = payOf(s, c), t = terms(c), times = s.done[c.job] ?? 0, stay = () => { contractPage(host, c); top(); };
  const o = order(host, c), back = () => { careerHome(host); top(); };
  host.backdrop(l.map, l.time);
  host.shell(h('img', { class: 'place', src: host.picture(l.map), alt: `Map: ${getMap(l.map).name}` }), h('p', { class: 'muted' }, `Contract, ${getMap(l.map).name}`),
    h('h2', {}, base.title), h('p', {}, h('strong', {}, `${c.who}: `), c.why), h('p', {}, base.goal),
    lines([['Pay', rs(pay)], ['Charging and travel', rs(-COSTS)], ['Drone', DRONES[d].name], ...(c.long ? [['Battery', SHOP.battery.name] as [string, string]] : []), ['One crash costs', rs(REPAIR[d])]]),
    t.length > 0 && h('h3', {}, 'The customer wants'), t.length > 0 && h('ul', { class: 'watch' }, t.map((x) => h('li', {}, x))),
    !!(c.within || c.clean) && h('p', { class: 'small muted' }, 'If you miss the time or the “no crash” rule, you still get half.'),
    times > 0 && pay < c.pay && h('p', { class: 'small muted' }, 'You have done this mission before, so it pays less than the first time.'),
    w && h('p', { class: 'need' }, `${w}.`, m ? (canBuy(s, m) ? '' : ` It costs ${rs(SHOP[m].price)}, and you have ${rs(s.money)}. Choose another contract for now.`) : ''),
    h('div', { class: 'row mt' }, h('button', { class: 'btn', onclick: () => host.fly(l, o, true) }, 'Show me first'), h('button', { class: 'btn', onclick: back }, 'Back')),
    h('h3', {}, 'How to fly it'), ...base.brief.map((b) => remade(h('p'), () => rich(host.read(b)))), base.watch && h('ul', { class: 'watch' }, base.watch.map((x) => h('li', {}, x))),
    h('p', { class: 'small muted mt' }, `This flight also gives the usual stars. The third one needs less than ${base.par} seconds.`));
  // The next thing to do is always on the screen, as on the Free flight page.
  const go = (text: string, run: () => void) => h('button', { class: 'btn go', onclick: run }, text), price = Math.min(s.money, repairCost(s, d));
  document.querySelector('.panel')!.append(h('div', { class: 'launch' }, h('div', {}, h('b', {}, rs(pay)), h('span', {}, w || c.who)), canFly(s, c) ? go('Fly this contract', () => host.fly(l, o))
    : m && canBuy(s, m) ? go(`Buy for ${rs(SHOP[m].price)}`, () => { buy(s, m); keep(s); stay(); }) : !m && canRepair(s, d) ? go(price ? `Repair for ${rs(price)}` : 'Repair for free', () => { repair(s, d); keep(s); stay(); }) : go('Other contracts', back)));
}

/** One flight for a customer. Crashes are written down at once; everything else at the end. */
function order(host: ModeHost, c: Contract): Order {
  let crashes = 0, restarts = 0;
  const home = () => { host.home(); careerHome(host); top(); }, t = [c.within && `Under ${c.within} seconds`, c.clean && 'No crash or restart'].filter(Boolean);
  return {
    base: missionOf(c), ask: t.length ? `Your customer wants: ${t.join('. ')}.` : `Your customer: ${c.who}. Take your time.`,
    leaving: 'If you leave now, the customer finds somebody else. You get no money, and your reputation falls by 2.',
    crashed() { crashes++; const s = books(); crash(s, c); keep(s); },
    restarted() { restarts++; },
    done(time) {
      const s = books(), r = finish(s, c, { time, crashes, restarts }), d = droneOf(c); keep(s);
      return [h('p', {}, h('strong', {}, r.missed.length ? `${c.who}: “Not what we agreed.” ` : crashes ? `${c.who}: “It arrived in the end.” ` : `${c.who}: “Very good work!” `), ...r.missed.map((x) => `${x} `)),
        lines([...r.rows.map(([a, v]): [string, string] => [a, rs(v)]), ['You have now', rs(s.money)], ['Reputation', `${s.rep}${r.rep ? ` (${r.rep < 0 ? '−' : '+'}${Math.abs(r.rep)})` : ''}`]]),
        !r.missed.length && !r.rep && s.rep < 100 && h('p', { class: 'small muted' }, 'Jobs of this size do not lift your reputation any more. Try a bigger one.'),
        damaged(s, d) && h('p', { class: 'need' }, `The ${named(d)} needs a repair.`),
        h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: home }, 'Back to my business'))];
    },
    left(flown) { if (flown) { const s = books(); giveUp(s, c); keep(s); } home(); },
  };
}

export const career: Mode = {
  id: 'career', title: 'Career', about: 'Build a small drone business. Fly for customers, earn money and buy better drones.', map: 'village',
  note: () => { const s = books(); return s.flights ? `${rs(s.money)}, reputation ${s.rep}` : ''; },
  page: (host) => { const s = books(); keep(s); careerHome(host); },
};
