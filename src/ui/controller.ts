import type { Input } from '../input/manager';
import { padMap, radioMap, read, sources, srcName, type Src } from '../input/mapping';
import type { Tilt } from '../input/tilt';
import { Wizard } from '../input/wizard';
import { store } from '../store';
import { h } from './dom';
import { drawSticks } from './hud';

/** The controller page: live check, guided setup, and help for a radio that does not show up. */
export class ControllerPage {
  readonly root = h('div');
  private wizard: Wizard | null = null;
  private live: (() => void) | null = null;
  private key = '';
  constructor(private readonly input: Input) {}

  render() {
    const { input } = this, pad = input.pad;
    this.key = `${pad?.id}|${this.wizard?.phase}|${this.wizard?.returning}|${input.sure}`;
    this.live = null;
    const view = !pad ? this.noPad() : this.wizard ? this.wizardView(this.wizard) : this.padView();
    this.root.replaceChildren(...view.flatMap((n) => (n ? [n as Node] : [])));
  }

  /** Every frame while the page is open. */
  tick(dt: number) {
    const p = this.input.pad;
    if (!p) this.wizard = null;
    if (p && this.wizard) this.wizard.update(p, dt);
    if (this.key !== `${p?.id}|${this.wizard?.phase}|${this.wizard?.returning}|${this.input.sure}`) this.render();
    this.live?.();
  }

  private noPad() {
    return [
      h('h2', {}, 'Connect your controller'),
      h('p', {}, 'Nothing found yet. Browsers hide a controller until you use it, so plug it in and ', h('strong', {}, 'push a stick all the way to one side'), '.'),
      h('h3', {}, 'RadioMaster and other EdgeTX radios'),
      h('ol', { class: 'how' },
        h('li', {}, 'Turn the radio on and choose any model. The internal RF module can stay off.'),
        h('li', {}, 'Plug a USB data cable into the radio. Use the data port: on some models a second port only charges.'),
        h('li', {}, 'When the radio asks, choose ', h('strong', {}, 'USB Joystick (HID)'), '. If it does not ask, look for USB Mode in the radio\'s system setup.'),
        h('li', {}, 'Move the sticks. The radio appears here.')),
      h('h3', {}, 'Other ways to fly'),
      h('ul', { class: 'watch' },
        h('li', {}, 'Any other RC radio with a USB joystick mode, or a USB simulator dongle.'),
        h('li', {}, 'Xbox, PlayStation and similar game controllers, by cable or Bluetooth.'),
        h('li', {}, 'Keyboard: ', ...['W S', 'A D', 'Arrow keys', 'Space'].flatMap((k, i) => [h('span', { class: 'key' }, k), [' throttle, ', ' yaw, ', ' pitch and roll, ', ' arm. Hold Shift for full stick. '][i]]), h('span', { class: 'key' }, 'Q Z'), ' camera tilt.'),
        h('li', {}, 'On a phone or tablet, two sticks appear on the screen.')),
      h('h3', {}, 'Still nothing?'),
      h('p', {}, 'Try Chrome or Edge, another cable (many only charge), and make sure no other program, such as a simulator, is using the radio. The page must be opened from https or localhost.'),
    ];
  }

  private canvas(height: number) {
    const el = h('canvas', { class: 'sticks', width: 840, height: height * 2, 'aria-label': 'Live stick positions' }), c = el.getContext('2d')!;
    return { el, draw: () => { c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 420, height); drawSticks(c, 182, height / 2, 170, 24, this.input.sticks, store.settings.stickMode); } };
  }

  private padView() {
    const { input } = this, m = input.map!, sticks = this.canvas(190);
    const bars = sources(input.pad!).slice(0, 24).map((s) => ({ s, el: h('i') }));
    const armText = h('strong'), modeText = h('span'), tiltText = h('span');
    // On a radio, axis 5 is what its own screen calls CH5.
    const label = (s: Src) => (input.radio && input.pad!.mapping !== 'standard' ? `CH${s.k === 'a' ? s.i + 1 : s.i + 9}` : srcName(s));
    const tilt = (t?: Tilt) => (!t ? 'not set' : t.kind === 'pair' ? `${label(t.up)} and ${label(t.down)}` : label(t.kind === 'dial' ? t.src : t.button.src));
    this.live = () => {
      sticks.draw();
      for (const b of bars) b.el.style.setProperty('--v', `${(read(input.pad!, b.s) + 1) * 50}%`);
      armText.textContent = m.arm ? label(m.arm.src) : 'not set';
      modeText.textContent = m.mode ? label(m.mode) : 'not set'; tiltText.textContent = tilt(m.tilt);
    };
    return [
      h('h2', {}, input.name),
      input.sure
        ? h('p', {}, input.radio ? 'Radio found, using the standard channel order: aileron, elevator, throttle, rudder.' : 'Connected. Check that the picture follows your hands.')
        : h('p', {}, h('strong', {}, 'We are guessing the layout of this controller. '), 'Run the setup once. It takes about a minute and is remembered.'),
      sticks.el,
      h('p', { class: 'small muted' }, `Shown as Mode ${store.settings.stickMode}. Arm: `, armText, '. Flight mode: ', modeText, '. Camera tilt: ', tiltText, '. Arming also works with throttle down and yaw right, held for a second.'),
      h('div', { class: 'row' },
        h('button', { class: `btn ${input.sure ? '' : 'go'}`, onclick: () => { this.wizard = new Wizard(); this.render(); } }, 'Set up my controller'),
        input.radio && h('button', { class: 'btn', onclick: () => { input.useMap(radioMap('AETR')); this.render(); } }, 'Channels are AETR'),
        input.radio && h('button', { class: 'btn', onclick: () => { input.useMap(radioMap('TAER')); this.render(); } }, 'Channels are TAER'),
        !input.radio && h('button', { class: 'btn', onclick: () => { input.useMap(padMap(store.settings.stickMode)); this.render(); } }, 'Use the gamepad layout')),
      input.pads.length > 1 && h('div', { class: 'mt' }, h('p', {}, 'More than one controller is connected. Fly with:'), h('div', { class: 'seg' }, input.pads.map((p) => h('button', { 'aria-pressed': p.index === input.pad!.index, onclick: () => { input.chosen = p.index; setTimeout(() => this.render(), 60); } }, p.id.split('(')[0])))),
      h('h3', {}, 'Raw channels'),
      h('p', { class: 'small muted' }, 'If a switch does nothing here, add it to a channel on your radio (Mixes page, CH5 and up).'),
      h('div', { class: 'chans' }, bars.map((b) => h('div', { class: 'chan' }, label(b.s), b.el))),
    ];
  }

  private wizardView(w: Wizard) {
    const { input } = this, bar = h('i'), next = h('button', { class: 'btn go', onclick: () => { w.next(input.pad!); this.render(); } }, 'Next');
    const done = w.phase === 'done';
    const sticks = done ? this.canvas(190) : null;
    if (done) { input.useMap(w.result()); this.key = `${input.pad?.id}|done|false|true`; }
    this.live = () => { bar.style.width = `${w.progress * 100}%`; next.disabled = !w.canNext; sticks?.draw(); };
    return [
      h('h2', {}, 'Controller setup'),
      h('div', { class: 'wiz', 'aria-live': 'polite' },
        h('p', { class: 'small muted' }, `Step ${w.number} of ${w.total}`),
        h('h3', {}, w.title), h('p', {}, w.help),
        sticks?.el,
        !done && w.phase !== 'rest' && h('div', { class: 'progress' }, bar),
        h('div', { class: 'row' },
          (w.phase === 'rest' || w.phase === 'range') && next,
          w.canSkip && h('button', { class: 'btn', onclick: () => { w.skip(); this.render(); } }, 'Skip'),
          done && h('button', { class: 'btn go', onclick: () => { this.wizard = null; this.render(); } }, 'It follows my hands'),
          h('button', { class: 'btn', onclick: () => { this.wizard = done ? new Wizard() : null; this.render(); } }, done ? 'Something is wrong, start again' : 'Cancel'))),
    ];
  }
}
