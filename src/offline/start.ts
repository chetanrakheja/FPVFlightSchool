import { takeOver } from './page';

// Imported first by main.ts: a waiting new version takes over here, before the game exists. If the page is about to
// reload, the rest is never started.
if (await takeOver()) await new Promise(() => {});
