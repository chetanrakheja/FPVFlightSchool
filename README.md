<img src="public/icon.svg" width="64" height="64" alt="">

# FPV Flight School

**Fly now: https://fpv.chetanrakheja.com/**

A browser simulator that teaches FPV drone flying, from the first take-off to racing. It has 30 lessons, 51 jobs and games on 18 maps, races, and a knock-out cup. The jobs include deliveries on a line, mapping, crop spraying, inspection, search, filming, landing on a moving trolley and drone football. It works with RadioMaster and other EdgeTX/OpenTX radios, other USB joysticks, game controllers, a keyboard, or touch.

## Run it

```bash
npm install
npm run dev        # open the printed http://localhost address
```

`npm run build` writes a static site to `dist/`. Any static host can serve it, from any folder. It must be served over **https** (or localhost), because browsers only allow controllers there. There is no server, account or tracking. Progress stays in the browser.

## Without internet

After one visit over https the whole game is kept on the device: every map, lesson and mission then works without internet. **Settings** shows when it is ready, and has an **Install** button where the browser offers one. On an iPhone: Share > Add to Home Screen, then open it once from there with internet, because it keeps its own copy (and its own stars). Safari deletes the data of a website nobody used for seven days; a game on the Home Screen keeps it. Flying with friends needs a network.

How it works: `src/offline/worker.js` is a small service worker. The build lists every file of `dist/` with its checksum and writes that list into `dist/sw.js`, so nothing is kept by hand. `npm run dev`, plain http and browsers without service workers play as always, with nothing kept. The only thing asked on the network is this website's own files.

**Updates.** A page always gets all its files from one version. The browser looks for a new version when the game is opened, when somebody comes back to the page, and once an hour, never during a flight. It is loaded beside the old one, and it only counts when every file matches its checksum, so a half published website is never used. It takes over the next time the game is opened, before anything is on the screen, if no other window of the game is open. **Settings > Use it now** does it at once. So after a release a pilot plays the old version at most until the visit after the one that loaded it. GitHub Pages can add ten minutes.

**The way out.** If a published service worker turns out to be bad:

1. In `vite.config.ts` write `plugins: [offline(false)]`, and publish as usual.
2. `sw.js` is then a worker that takes over at once, deletes the kept files and removes itself. Each browser gets it on its next visit, and the visit after that is a plain website. Stars and times stay.
3. Do not just delete `sw.js`: browsers would keep the bad one. Leave this version online until everybody has been back, then a repaired one can go out with `offline(true)`.

## Connect a RadioMaster

1. Turn the radio on and plug in a USB data cable.
2. Choose **USB Joystick (HID)** on the radio.
3. Open the page in Chrome or Edge and push a stick all the way to one side.

The standard channel order (aileron, elevator, throttle, rudder) works at once. CH5 arms, CH6 picks the mode in free flight. For anything else use **Controller > Set up my controller**.

| | Radio | Game controller | Keyboard |
|---|---|---|---|
| Arm | CH5, or throttle down and yaw right for a second | A / Cross | Space |
| Reset | set in the wizard | Y / Triangle | R |
| Let go of a load | hold steady, or a switch set in the wizard | B / Circle | E |
| Pause | Esc on the keyboard | same | Esc |

The view buttons at the top right (or C) switch between FPV, behind the drone, and the ground. Your choice is kept.

Radios get raw throttle. Sticks that spring back (game controller, keyboard, touch) hold height at the centre in self-level mode.

## On a phone

Open the same address on the phone. Put a thumb down anywhere on the left or right half and the stick comes to it. Sideways gives the widest view. Touch works over plain http, so any static server on the same network will do. On an iPhone, Share > Add to Home Screen removes the browser bars.

Lesson text uses tokens such as `{y+}` (`src/lessons/words.ts`), which become "push the left stick right", "hold D" and so on for whatever the pilot is holding.

The game is in English and Hindi. How a line is translated, and how to add one: [docs/languages.md](docs/languages.md).

## Race, build and do tricks

- **Race** has a new course every day (the same for everybody, made from the date), the built-in tracks, and your own courses. The best lap of each course is saved and flies with you as a see-through ghost, with the time ahead or behind at every gate.
- **Medals**: every course has bronze, silver and gold lap times, worked out from its gates.
- **Race > Knock-out cup**: three rounds against computer pilots. The last one in each round is out. They are real flights by the demo pilot, recorded before the round starts, so they obey the same physics.
- **Race > Build a course**: put gates on any map from above, by mouse, touch or keyboard (arrows move a gate, `[` and `]` turn it, Delete removes it, Ctrl+Z undoes). A course can be saved, flown at once, and shared as a link that holds the whole course.
- **Jobs and games > Build a mission**: put tasks on any map (fly to a point, land, bring a parcel, collect coins, take a photo, charge), in any order, with a time for the third star. It warns about tasks that stand inside something or that no way leads to. The mission is flown with the ordinary engine and shared as a link that holds all of it. Results are kept apart: they never count as stars, badges or deliveries.
- **Free flight** names tricks and joins them into a score. The trick list there shows how to do each one and what to try next.

- **Race > Fly with friends**: up to four pilots fly around together, race, or play tag, each on their own device. The host sends an invite link, the friend sends a reply code back, and the browsers connect directly (WebRTC). It nearly always works on the same Wi-Fi. Between other networks it depends on the network, because there is no relay (TURN) server.

- **Free flight** can also have rain or fog. A train, cars, a tractor, a boat and birds move about there. The vehicles are solid; the birds keep away. They stay out of races, challenges, flights with friends, and every mission that does not ask for them.

- **Drones**: besides the FPV drones there is a camera drone (keeps its place, camera tilts with Q and Z, the direction pad, two screen buttons, or a knob from the setup wizard) and a heavy lifter for the large loads in Deliveries.

- **Challenges**: longer games with their own rules. Landing roulette, Delivery rush (choose orders, carry parcels, plan the charging), Battery run (small tasks in growing wind), Explore (five hidden stones on every map), Precision (pipes, windows, train carriages, the house), Cinematic (film three shots smoothly with the camera drone), Kite festival (film marked kites without touching a string) and Copy the pilot (watch a short flight, then repeat it at the same places and times).

- **Career** (on the Challenges page): a small drone business in rupees. Customers order missions that already exist, sometimes with weather, a time limit or no crash allowed. Money buys drones, a big battery and repairs, and reputation brings better customers. It locks nothing outside itself, and its flights give the usual stars. All prices are game values.

- **Pilot log** (on the Lessons page): a rank and 16 badges for lessons, jobs, races, tricks and the cup. **Jobs and games** also has a job of the day.

- **Crash replay**: after a crash in a lesson, job, free flight or solo race, a small card names the reason and offers the last seconds from outside, slowly before the impact (V, a tap, or the right stick held to the right). The flight still starts again by itself.
- **Coach**: small counts of what goes wrong lead to one suggested lesson at a time, which can be dismissed.
- **Flight mode**: five games can also be flown in Horizon or Acro, each with its own best time.

There is no server of ours: lap times, ghosts and courses stay on the device. Besides the files of this website, the only thing ever asked on the network is one public STUN server, `stun.cloudflare.com`, and only after somebody presses Host or Join. Friends who connect can see each other's network address, and the page says so.

## How it is built

- `src/sim`: physics at 500 Hz (Betaflight "Actual" rates, motor lag, drag, prop wash, wind, battery), maps, collisions, and the demo pilot. No browser code.
- `src/lessons`: the curriculum as data, and the engine that runs it. To add a lesson, add an entry to `curriculum.ts`.
- `src/lessons/activities.ts`: the jobs and games, also as data. `jobs.ts` holds the rules of each kind of job: what counts, what to say, and where to fly next. The demo pilot, the small map and the coaching all use the same `guide`.
- `src/lessons/missions`: newer jobs. `signal.ts` works out the video signal from what stands between pilot and drone, and `wildlife.ts` holds the animals that can be scared.
- `src/sim/traffic.ts` and `birds.ts`: what moves on the maps. A position depends only on the clock. `weather.ts` holds the numbers for rain and fog. A lesson can ask for both with `traffic` and `weather`.
- `src/lessons/own`: missions that players make. `mission.ts` checks every value and turns a mission into a `Lesson`, `check.ts` finds tasks that cannot be done, `share.ts` is the link, `edit.ts` the builder without a screen. Links are never trusted: `cleanMission` is the only way in. Both builders share the map in `src/ui/table.ts`.
- `src/sim/load.ts`: a load on a line. Nothing else in the physics changes when no load is carried.
- `src/sim/sites.ts`: fixed places on the work maps. Jobs read their positions from it.
- `src/race`: courses, lap timing, ghosts, tricks, the course of the day, and the rules of the course builder and its links. No drawing here. Everything that flies gates uses the same small `Course` (`course.ts`). A daily course depends on the maps, so changing a map can change the course of a day. New maps join only from a fixed later date (`STRICT` and `TAJ_FROM` in `daily.ts`).
- `src/race/cup.ts` and `medals.ts`: the rules of the cup and the medal times.
- `src/modes`: the challenges. The rules (`delivery.ts`, `survival.ts`, `explore.ts`, `precision.ts`) hold no drawing. `places.ts` lists the hidden stones by map, and `tight.ts` the precision courses.
- `src/career`: the Career mode. `contracts.ts` lists every contract as data, and `rules.ts` holds money, repairs, reputation and offers. No browser code. The pages are in `src/modes/career-page.ts`. A mission flown for somebody is an `Order` (`src/modes/types.ts`), and `main.ts` only reports to it.
- `src/progress`: the pilot log and the job of the day, worked out from the saved progress.
- `src/friends`: flying together. `code.ts` squeezes a WebRTC description into a short code, `wire.ts` holds every message and checks what arrives, `room.ts` is the room and the race (no browser code), `tag.ts` holds the rules of tag, which only the host runs, `smooth.ts` draws steady movement from 20 places a second, `rtc.ts` is the connection.
- `src/race/replay.ts`: the last ten seconds of flight and the reason for a crash. `src/progress/coach.ts`: the counts and the suggestion.
- `src/lessons/missions/drills.ts` and `src/lessons/trouble.ts`: emergency drills. A step with `trouble` gets a weak motor, a gust or a lost picture.
- `src/sim/fleet.ts`: the drones and everything that depends on which one it is (weight, look, sound, line, camera). `hold.ts` is the position hold of the camera drone, `gimbal.ts` its camera, and `src/render/drones.ts` draws each shape.
- `src/modes/films.ts` holds the shots of the Cinematic challenge, and `reel.ts` its scoring.
- `src/offline`: flying without internet. `worker.js` is the service worker with the rule for updates, `build.ts` writes the file list, `remove.js` is the way out, and `page.ts` and `start.ts` are the side of the page.
- `src/render/ghost.ts`: a see-through drone with a colour and a name.
- `src/input`: controller detection, mapping and the setup wizard.
- `src/render`, `src/ui`: three.js scene, HUD and menus.
- `src/sim/taj.ts`: the Taj Mahal, built from two shapes of its own, `turned` (domes, towers) and `arch` (a wall with a pointed arch). Like every `Prop` they make the picture and the walls of the physics from the same numbers.
- `src/sim/models.ts` and `src/render/models.ts`: a few models made by others, with their credits and collision boxes. `e2e/props.mjs` packs them.

## Graphics

`src/render/effects.ts` lists what High adds. The physics knows nothing of any of it: ground, water and walls stay exactly where they were.

- **Light** (`haze.ts`): the sky lights everything and shows in smooth surfaces. The light is made from the sky shader itself, once for each map or change of weather, and the plain lamp steps back by as much.
- **Water** (`water.ts`): ripples that only bend the light, never the height, and a true mirror picture for one level of water on each map (`MIRROR` in `scene.ts`). Other water mirrors the sky. Painted strokes stay visible, so that height can be judged.
- **Haze and grading** (`haze.ts`): far things fade into exactly the colour of the sky behind them, warmer towards a low sun. The grading is a few sums at the end of each material, so it needs no extra pass. Low has the haze only. Rain and fog hide things exactly as before.
- **Surfaces** (`textures.ts`): the colour pictures also serve as height pictures. Everything is still drawn in code, nothing is downloaded.
- **Mountains** (`mountains.ts`): rock, loose stones and snow are painted on the same triangles as before. The peaks behind them stand outside the area where anybody can fly.
- **Clouds** (`clouds.ts`): soft pictures in one draw call, from 84 m up, above every job.

When High is too slow, the mirror picture, the clouds and the sharpness of dense screens go first, then shadows and more sharpness, as before (`easeOff`). Motion blur exists only in `e2e/film.mjs`, for films about the game: in flight it would hide what a learner must see.

## Checks

```bash
npm test           # physics, controllers, every lesson flown by the demo pilot, and a simulated beginner who only follows the coaching
npm run e2e        # the real interface with pretend controllers, in Chromium
npm run e2e -- Phone   # only the tests with this word in their name
node e2e/race.mjs      # after a build: pictures of the Race tab, ghost, tricks and builder, in .screenshots/race/
node e2e/friends.mjs   # after a build: two pages that fly together, in .screenshots/friends/
node e2e/offline.mjs   # without internet, updates between two builds, broken downloads and the way out (makes its own builds)
node e2e/missions.mjs  # after a build: pictures of every job, desktop and phone, in .screenshots/missions/
npm run shots      # screenshots into .screenshots/
npm run thumbs     # rebuild the map pictures
node e2e/film.mjs stills   # after a build: the same views every time, for comparing two versions. Also clips and measure, see the file
```

## Sources for the jobs

- Spray height, speed, wind and distance from water: [Crop Specific SOP for the Application of Pesticides with Drones](https://croplifeindia.org/wp-content/uploads/2024/01/TTC_SOP_2023-4.pdf), Ministry of Agriculture and Farmers Welfare.
- Photo overlap: a [Survey of India mapping tender](https://surveyofindia.gov.in/documents/tenders/document-27567-tender.pdf) (80% front, 70% side) and [Pix4D](https://support.pix4d.com/hc/en-us/articles/115002471546).
- Village maps: [SVAMITVA](https://svamitva.nic.in/).
- Sun needed for heat pictures of solar panels: [IEA PVPS T13-25:2022](https://iea-pvps.org/wp-content/uploads/2022/11/IEA-PVPS-Report-T13-25-2022-OandM-Guidelines.pdf).
- Mountain delivery, Keylong to Tholang: [The Tribune, October 2023](https://www.tribuneindia.com/news/himachal/pilot-run-icmr-uses-drone-to-deliver-medicines-in-tough-terrains-of-himachal-pradesh-554787).
- Forest fire season: [NDRF](https://ndrf.gov.in/sites/default/files/Forset%20Fire.pdf). Satellite fire alerts: [Forest Survey of India](https://fsi.nic.in/focus-areas?pgID=focus-areas).
- Animals and drones: [a study of African antelopes](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0288975) (fewer react to a higher drone) and [a review](https://edepot.wur.nl/693434) (40 to 80 m).
- Nilgai: [Mongabay India](https://india.mongabay.com/2025/03/farmers-see-red-as-blue-bulls-raid-their-fields/).
- Yearly bridge inspection after the monsoon: [Indian Railways Bridge Manual](https://www.scribd.com/document/892354838/IRS-Bridge-Manual-2024) (a copy; we did not find the official page).
- Climbing to get the video back, and failsafe: [Betaflight GPS Rescue](https://betaflight.com/docs/wiki/guides/current/GPS-Rescue).
- Light on a drone at night in the USA: [14 CFR 107.29](https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-107/subpart-B/section-107.29).
- Drones at the Taj Mahal: [Dos and Don'ts, official website](https://www.tajmahal.gov.in/dos-and-donts.aspx): "Drone camera is strictly prohibited inside and around the Taj Mahal." Read on 28 December 2026.
- We found no single official distance for turbine or power line inspection. The game uses distances like those inspection companies publish, and says so.

## Models by others

Four models at the railway station are by [Polyfork](https://polyfork.dev), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([their licence page](https://polyfork.dev/licensing), read on 28 December 2026). Changed: the parts of each are joined into one mesh and packed into a smaller file. The credits are also in Settings and in each file.

- [Mumbai Auto-Rickshaw](https://polyfork.dev/asset/mumbai-auto-rickshaw-e397c9) by Polyfork, CC BY 4.0
- [Mumbai Black-and-Yellow Taxi](https://polyfork.dev/asset/mumbai-black-and-yellow-85934e) by Polyfork, CC BY 4.0
- [Mumbai Vada Pav Cart](https://polyfork.dev/asset/mumbai-vada-pav-cart-df37ef) by Polyfork, CC BY 4.0
- [Mumbai Paan and Tea Kiosk](https://polyfork.dev/asset/mumbai-paan-and-tea-e5da20) by Polyfork, CC BY 4.0

Only their mesh files may be here. The `.mjs` source modules of Polyfork must not be added to this repository.

## Limits

- The physics is tuned to feel right, not measured from a real drone.
- Spraying, mapping and heat pictures are simple models for practice. Real drones for these jobs usually fly a planned route by themselves.
- The India page summarises the Drone Rules, 2021 and is not legal advice. Practice here does not count towards a DGCA certificate.
