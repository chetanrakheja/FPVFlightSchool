# Round three: rules for everyone who builds a part

Branch `round-three`. Nobody pushes, opens a PR, or touches `main`. The owner is asked before anything is published.

## Extension points
- **Map**: a maker in its own `src/sim/<name>.ts`, one entry in `makers` (`src/sim/maps.ts`), two or more pads in `src/sim/chargers.ts`, fixed places in `src/sim/sites.ts`, a picture in `public/maps/` (`npm run thumbs`). Every map starts at (0,0,0) with 2 m clear for the helipad. New maps must not change old daily courses: read `STRICT` in `src/race/daily.ts`.
- **Mission** (steps, coach, demo pilot, three stars): `Lesson` data. Put new ones in `src/lessons/missions/<name>.ts` and spread them into a module in `activities.ts`. New kinds of task: a `Step` in `types.ts`, a `Job` in its own file, one line in `makeJob`, a drawing in `src/render/`, and support in `src/sim/pilot.ts` so the demo pilot can fly it. `battery: 0.4` makes the battery run down; the step `charge` is a stop on a charging pad.
- **Challenge** (own rules, score, no steps): extend `ModeFlight`, give it a `ModeView` and a `Mode` page, add it to `src/modes/index.ts`. `src/modes/roulette.ts` and `roulette-page.ts` are the example. Scores: `src/modes/scores.ts`. Other saved data: `store.modes[id]`.
- `src/main.ts`, `types.ts`, `index.ts`, `store.ts`, `style.css` and `README.md` are shared. Keep edits there to a few lines, so branches merge. Put the rest in new files.

## Style
- Follow the code around you: small files, plain names, comments only for what is not obvious. No new dependencies, no network, no server.
- Text for players is simple English for beginners, in short sentences. No em dashes. Use the tokens of `words.ts` (`{t+}`) and never name a key directly.
- `src/sim`, `src/lessons` and the rules of modes hold no browser code, so tests can fly them.
- Everything must work with radio, game controller, keyboard and touch, on a 320 px phone, and on Low graphics.
- Old saves must keep loading. New saved fields need a default.

## Checks (this computer has 4 cores and other agents are using it)
- `ln -s /home/chetanrakheja/.t3/projects/fpv/node_modules node_modules` in a new worktree. Never commit that link.
- `npx tsc --noEmit`; `npx vitest run <name> --maxWorkers=2` while working; the full `npx vitest run --testTimeout=30000 --maxWorkers=2` once at the end.
- `npx vite build`, then `node e2e/run.mjs "words|of tests"` for the tests you touch, and the three `Jobs all finish` parts if you added missions. Drawing is slow here (software): 0.7 s a frame.
- Every mission must be flown by the demo pilot with no crash and under 80% of `par` (`lessonSuite` checks it). Every challenge needs tests of its rules, and a test that a scripted pilot can score.
- Add pictures of your screens to `e2e/round3.mjs`, run it for them, and LOOK at each picture. Fix what looks wrong. They go to `.screenshots/round3/` in your own worktree.
- Commit in small steps with plain messages. Do not raise timeouts or weaken a test to get it green.

## Report back
Branch and last commit, what works, what you left out, test results as they were, paths of the pictures, and anything the merge must know.
