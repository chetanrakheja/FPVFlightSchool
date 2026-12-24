type Child = Node | string | false | null | undefined;
type Attrs = Record<string, unknown>;
/** Minimal element builder. `onclick` and friends are attached as properties. Text is always escaped. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) (el as unknown as Attrs)[k] = v; else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.flat().filter((c): c is Node | string => c !== false && c !== null && c !== undefined));
  return el;
}
/** **bold** only. */
export const rich = (s: string) => s.split('**').map((t, i) => (i % 2 ? h('strong', {}, t) : t));
export const starRow = (n: number) => h('span', { class: 'stars', role: 'img', 'aria-label': `${n} of 3 stars` }, [0, 1, 2].map((i) => h('i', { class: i < n ? 'on' : '' })));
