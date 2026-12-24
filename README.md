<img src="public/icon.svg" width="64" height="64" alt="">

# FPV Flight School

A browser simulator that teaches FPV drone flying, from the first take-off to racing. It works with RadioMaster and other EdgeTX/OpenTX radios, other USB joysticks, game controllers, a keyboard, or touch.

## Run it

```bash
npm install
npm run dev        # open the printed http://localhost address
```

`npm run build` writes a static site to `dist/`. Any static host can serve it, from any folder. It must be served over **https** (or localhost), because browsers only allow controllers there. There is no server, account or tracking. Progress stays in the browser.

## Connect a RadioMaster

1. Turn the radio on and plug in a USB data cable.
2. Choose **USB Joystick (HID)** on the radio.
3. Open the page in Chrome or Edge and move a stick.

The standard channel order (aileron, elevator, throttle, rudder) works at once. CH5 arms, CH6 picks the mode in free flight. For anything else use **Controller > Set up my controller**.

| | Radio | Game controller | Keyboard |
|---|---|---|---|
| Arm | CH5, or throttle down and yaw right for a second | A / Cross | Space |
| Reset | set in the wizard | Y / Triangle | R |
| Pause | Esc on the keyboard | same | Esc |

The view buttons at the top right (or C) switch between FPV, behind the drone, and the ground. Your choice is kept.

Radios get raw throttle. Sticks that spring back (game controller, keyboard, touch) hold height at the centre in self-level mode.

## On a phone

Open the same address on the phone. Put a thumb down anywhere on the left or right half and the stick comes to it. Sideways gives the widest view. Touch works over plain http, so any static server on the same network will do. On an iPhone, Share > Add to Home Screen removes the browser bars.

Lesson text uses tokens such as `{y+}` (`src/lessons/words.ts`), which become "push the left stick right", "hold D" and so on for whatever the pilot is holding.

## How it is built

- `src/sim`: physics at 500 Hz (Betaflight "Actual" rates, motor lag, drag, prop wash, wind, battery), maps, collisions, and the demo pilot. No browser code.
- `src/lessons`: the curriculum as data, and the engine that runs it. To add a lesson, add an entry to `curriculum.ts`.
- `src/input`: controller detection, mapping and the setup wizard.
- `src/render`, `src/ui`: three.js scene, HUD and menus.

## Checks

```bash
npm test           # physics, controllers, every lesson flown by the demo pilot, and a simulated beginner who only follows the coaching
npm run e2e        # the real interface with pretend controllers, in Chromium
npm run e2e -- Phone   # only the tests with this word in their name
npm run shots      # screenshots into .screenshots/
npm run thumbs     # rebuild the map pictures
```

## Limits

- The physics is tuned to feel right, not measured from a real drone.
- The India page summarises the Drone Rules, 2021 and is not legal advice. Practice here does not count towards a DGCA certificate.
