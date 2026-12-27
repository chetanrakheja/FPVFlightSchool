/** The page's side of flying without internet. The rule for updates is at the top of worker.js. */

const params = new URLSearchParams(location.search);
/** Not with `npm run dev`, not after `offline(false)`, and in the browser tests only when they ask for it. */
const on = !!import.meta.env.OFFLINE && (!params.has('test') || params.has('offline'));
/** Missing over plain http and in some private windows. */
const box = on && 'serviceWorker' in navigator ? navigator.serviceWorker : null;
const HOUR = 3600000;

interface InstallEvent extends Event { prompt(): Promise<unknown> }
export type OfflineState = 'none' | 'saving' | 'ready' | 'failed';
export const offline = {
  state: (box ? 'saving' : 'none') as OfflineState,
  /** A newer version is on the device and waits for the next start. */ update: false,
  install: null as InstallEvent | null,
  /** Set by the page that shows all this. */ changed: () => {},
};
const set = (o: Partial<typeof offline>) => { Object.assign(offline, o); offline.changed(); };

/** Ask a worker something. Null when it does not answer in time. */
const ask = (w: ServiceWorker, text: string, wait: number) => new Promise<boolean | null>((yes) => {
  const { port1, port2 } = new MessageChannel(); port1.onmessage = (e) => { port1.close(); yes(e.data === true); };
  window.setTimeout(() => yes(null), wait); w.postMessage(text, [port2]);
});

/** If a newer version waits, load it now. True: the page is about to reload. Only call this when nothing is lost by that. */
export async function takeOver(): Promise<boolean> {
  try {
    if (!box?.controller) return false;
    const waiting = (await box.getRegistration())?.waiting; if (!waiting) return false;
    const switched = new Promise<boolean>((yes) => { box.addEventListener('controllerchange', () => yes(true), { once: true }); window.setTimeout(() => yes(false), 4000); });
    if (!(await ask(waiting, 'take over', 1500)) || !(await switched)) return false;
    location.reload(); return true;
  } catch { return false; }
}

async function tidy() {
  const here = new URL('./', location.href), reg = await navigator.serviceWorker?.getRegistration(); if (reg?.scope === here.origin + here.pathname) await reg.unregister();
  for (const name of await caches.keys()) if (name.startsWith(`fpv-offline ${here.origin}${here.pathname} `)) await caches.delete(name);
}

/** Start keeping the game on this device. `busy` is true while somebody flies: then nothing is downloaded. */
export function startOffline(busy: () => boolean) {
  const net = () => document.body.classList.toggle('no-net', !navigator.onLine);
  net(); addEventListener('online', net); addEventListener('offline', net);
  // Without this some browsers show their own bar. The button on the Settings page is enough.
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set({ install: e as InstallEvent }); });
  addEventListener('appinstalled', () => set({ install: null }));
  // After `offline(false)`: an old page may still have saved files while the worker was being removed.
  if (import.meta.env.PROD && !import.meta.env.OFFLINE) void tidy().catch(() => { /* nothing to remove */ });
  if (!box) return;
  const start = async () => {
    const reg = await box.register('./sw.js', { updateViaCache: 'none' });
    const check = async () => { if (reg.active) set({ state: (await ask(reg.active, 'ready?', 60000)) ? 'ready' : 'failed' }); };
    const watch = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => {
      set({ update: !!reg.waiting && !!reg.active });
      if (w.state === 'activated') void check(); else if (w.state === 'redundant' && !reg.active) set({ state: 'failed' });
    });
    watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing)); set({ update: !!reg.waiting && !!reg.active }); void check();
    const look = () => { if (!document.hidden && !busy()) reg.update().catch(() => { /* no internet now */ }); };
    document.addEventListener('visibilitychange', look); window.setInterval(look, HOUR);
  };
  const go = () => void start().catch(() => set({ state: 'failed' }));
  // The first visit gets its own files first.
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
