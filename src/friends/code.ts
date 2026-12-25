import { plainText } from '../race/course';

/**
 * What two browsers must tell each other before they can connect, squeezed into a short code.
 * A session description is mostly the same text every time, so only the parts that differ are sent.
 */
export interface Signal { kind: 'invite' | 'reply'; /** Which invite this is, or answers. */ id: number; name: string; ufrag: string; pwd: string; print: Uint8Array; active: boolean; paths: Path[] }
/** One address where a browser may be reached. `seen` is how the network looks from outside. */
export interface Path { kind: 'v4' | 'v6' | 'mdns'; seen: boolean; address: string; port: number }

export const JOIN = '#join=', REPLY = 'FPV-', NAME = 12;
const KINDS = ['v4', 'v6', 'mdns'] as const, MOST_PATHS = 8, LONGEST = 600;

/** A nickname from anywhere, made safe and short. */
export const cleanNick = (v: unknown, or = 'Pilot') => [...plainText(v)].slice(0, NAME).join('').trim() || or;

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
function v6Bytes(a: string): number[] | null {
  if (!/^[0-9a-f:]+$/i.test(a) || a.split('::').length > 2) return null;
  const [l, r] = a.split('::').map((s) => (s ? s.split(':') : [])), gap = r ? 8 - l.length - r.length : 0; if (gap < 0) return null;
  const g = [...l, ...Array<string>(gap).fill('0'), ...(r ?? [])]; if (g.length !== 8 || g.some((x) => !/^[0-9a-f]{1,4}$/i.test(x))) return null;
  return g.flatMap((x) => { const n = parseInt(x, 16); return [n >> 8, n & 255]; });
}
function addressBytes(p: Path): number[] | null {
  if (p.kind === 'v4') { const n = p.address.split('.').map(Number); return n.length === 4 && n.every((x) => Number.isInteger(x) && x >= 0 && x < 256) ? n : null; }
  if (p.kind === 'v6') return v6Bytes(p.address);
  const u = /^([0-9a-f-]{36})\.local$/i.exec(p.address)?.[1].replace(/-/g, ''); return u?.length === 32 ? u.match(/../g)!.map((x) => parseInt(x, 16)) : null;
}
function addressText(kind: Path['kind'], b: Uint8Array) {
  if (kind === 'v4') return b.join('.');
  const s = hex(b); return kind === 'v6' ? s.match(/.{4}/g)!.map((x) => parseInt(x, 16).toString(16)).join(':') : `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}.local`;
}
const sum = (b: Uint8Array) => { let n = 7; for (const x of b) n = (n * 31 + x) & 0xffff; return n; };

export function pathOf(line: string): Path | null {
  const m = /candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/i.exec(line); if (!m) return null;
  const address = m[1], kind = /\.local$/i.test(address) ? 'mdns' : address.includes(':') ? 'v6' : 'v4', p: Path = { kind, seen: m[3].toLowerCase() === 'srflx', address, port: Number(m[2]) };
  return addressBytes(p) && p.port > 0 && p.port < 65536 ? p : null;
}
/** Take the parts that matter out of a session description. */
export function fromSdp(sdp: string, kind: Signal['kind'], id: number, name: string): Signal {
  const get = (k: string) => new RegExp(`^a=${k}:(.+?)\\s*$`, 'm').exec(sdp)?.[1] ?? '', print = /^sha-256 ([0-9A-F:]{95})$/i.exec(get('fingerprint'))?.[1]; if (!print) throw new Error('no fingerprint');
  const all = sdp.split(/\r?\n/).filter((l) => l.startsWith('a=candidate:')).map(pathOf).filter((p): p is Path => !!p), score = (p: Path) => (p.seen ? 0 : 1) + (p.kind === 'v6' ? 1 : 0);
  // Some of each: addresses from outside for other networks, addresses inside for the same Wi-Fi.
  const seen = all.filter((p) => p.seen).slice(0, 3), paths = [...seen, ...all.filter((p) => !p.seen).sort((a, b) => score(a) - score(b))].slice(0, 6);
  return { kind, id, name, ufrag: get('ice-ufrag'), pwd: get('ice-pwd'), print: Uint8Array.from(print.split(':'), (x) => parseInt(x, 16)), active: get('setup') !== 'passive', paths };
}
export function toSdp(s: Signal): string {
  return ['v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=ice-ufrag:${s.ufrag}`, `a=ice-pwd:${s.pwd}`,
    `a=fingerprint:sha-256 ${[...s.print].map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(':')}`, `a=setup:${s.kind === 'invite' ? 'actpass' : s.active ? 'active' : 'passive'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:65536', ''].join('\r\n');
}
export const candidates = (s: Signal) => s.paths.map((p, i) => `candidate:${i + 1} 1 udp ${p.seen ? 1677721855 - i * 256 : 2122260223 - i * 256} ${p.address} ${p.port} typ ${p.seen ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`);

export function encode(s: Signal): string {
  const name = new TextEncoder().encode(cleanNick(s.name)), str = (t: string) => [t.length, ...[...t].map((c) => c.charCodeAt(0))];
  const b = [s.kind === 'invite' ? 1 : s.active ? 2 : 3, s.id >> 8, s.id & 255, name.length, ...name, ...str(s.ufrag), ...str(s.pwd), ...s.print, s.paths.length];
  for (const p of s.paths) b.push(KINDS.indexOf(p.kind) * 2 + (p.seen ? 1 : 0), ...addressBytes(p)!, p.port >> 8, p.port & 255);
  const c = sum(Uint8Array.from(b)); b.push(c >> 8, c & 255);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const inviteLink = (s: Signal, page: string) => page.split('#')[0].split('?')[0] + JOIN + encode(s);
export const replyCode = (s: Signal) => REPLY + encode(s);

/** Read a code, a link, or a whole chat message with one in it. The text comes from outside, so every byte is checked. */
export function read(text: string): Signal | null {
  if (text.length > 20000) return null;
  const at = [JOIN, REPLY].map((m) => [text.lastIndexOf(m), m] as const).filter(([i]) => i >= 0).sort((a, b) => b[0] - a[0])[0];
  const code = (at ? text.slice(at[0] + at[1].length) : text.trim()).match(/^[\w-]+/)?.[0]; if (!code || code.length > LONGEST) return null;
  try {
    const b = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); let i = 0;
    const take = (n: number) => { if (i + n > b.length - 2) throw new Error('short'); i += n; return b.subarray(i - n, i); };
    if (b.length < 60 || sum(b.subarray(0, -2)) !== (b[b.length - 2] << 8) + b[b.length - 1]) return null;
    const [type, hi, lo, n] = take(4); if (type < 1 || type > 3 || n > NAME * 4) return null;
    const name = cleanNick(new TextDecoder('utf-8', { fatal: true }).decode(take(n)));
    // Only the characters the standard allows, so nothing here can add a line to the description.
    const word = (min: number, max: number) => { const len = take(1)[0], s = String.fromCharCode(...take(len)); if (len < min || len > max || !/^[A-Za-z0-9+/]+$/.test(s)) throw new Error('word'); return s; };
    const ufrag = word(4, 32), pwd = word(22, 48), print = take(32).slice(), count = take(1)[0]; if (!count || count > MOST_PATHS) return null;
    const paths: Path[] = [];
    for (let k = 0; k < count; k++) { const t = take(1)[0], kind = KINDS[t >> 1]; if (!kind) return null; const address = addressText(kind, take(kind === 'v4' ? 4 : 16)), [p, q] = take(2), port = (p << 8) + q; if (!port) return null; paths.push({ kind, seen: !!(t & 1), address, port }); }
    return i === b.length - 2 ? { kind: type === 1 ? 'invite' : 'reply', id: (hi << 8) + lo, name, ufrag, pwd, print, active: type !== 3, paths } : null;
  } catch { return null; }
}
