import { candidates, fromSdp, pathOf, toSdp, type Signal } from './code';
import type { Link } from './room';
import { MAX_TEXT } from './wire';

/** One public server that tells a browser how its network looks from outside. Asked only after somebody pressed Host or Join. */
export const STUN = ['stun:stun.cloudflare.com:3478'];
/** Milliseconds: gathering usually ends sooner; a blocked server must not hold up the same Wi-Fi. */
const ENOUGH = 3500, LONGEST = 9000, AGAIN = 4000;

/** A direct line to one other browser: ordered text for events, and a fast lane where a lost packet is simply lost. */
export class Wire implements Link {
  onopen = () => {}; onclose = () => {}; ontext = (_: unknown) => {}; onfast = (_: unknown) => {};
  isOpen = false; /** Words that came before both lanes were open. */ private early: unknown[] = []; private done = false; private again = 0;
  private readonly pc: RTCPeerConnection; private readonly events: RTCDataChannel; private readonly moves: RTCDataChannel;
  constructor(stun: string[]) {
    this.pc = new RTCPeerConnection({ iceServers: stun.length ? [{ urls: stun }] : [] });
    this.events = this.pc.createDataChannel('events', { negotiated: true, id: 0 }); this.moves = this.pc.createDataChannel('moves', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); this.moves.binaryType = 'arraybuffer';
    const ready = () => { if (this.done || this.isOpen || this.events.readyState !== 'open' || this.moves.readyState !== 'open') return; this.isOpen = true; clearInterval(this.again); this.onopen(); for (const d of this.early.splice(0)) this.ontext(d); };
    this.events.onopen = this.moves.onopen = ready; this.events.onclose = this.moves.onclose = () => this.lost();
    this.events.onmessage = (e) => { if (this.isOpen) this.ontext(e.data); else if (this.early.length < 20) this.early.push(e.data); }; this.moves.onmessage = (e) => this.onfast(e.data);
    // Before the line has opened "failed" is not the end: the other side may not have the code yet.
    this.pc.onconnectionstatechange = () => { if (this.isOpen && (this.pc.connectionState === 'failed' || this.pc.connectionState === 'closed')) this.lost(); };
  }
  async invite(id: number, name: string): Promise<Signal> { await this.pc.setLocalDescription(await this.pc.createOffer()); return this.gather('invite', id, name); }
  async accept(reply: Signal) { await this.pc.setRemoteDescription({ type: 'answer', sdp: toSdp(reply) }); this.knock(reply); }
  async answer(invite: Signal, name: string): Promise<Signal> {
    await this.pc.setRemoteDescription({ type: 'offer', sdp: toSdp(invite) }); await this.pc.setLocalDescription(await this.pc.createAnswer());
    const s = await this.gather('reply', invite.id, name); this.knock(invite); return s;
  }
  /** Browsers stop trying an address after some seconds, but a code sent by chat takes minutes. So offer the addresses again and again. */
  private knock(s: Signal) {
    const go = () => { for (const candidate of candidates(s)) void this.pc.addIceCandidate({ candidate, sdpMid: '0', sdpMLineIndex: 0 }).catch(() => { /* an address this browser cannot use */ }); };
    go(); clearInterval(this.again); this.again = window.setInterval(() => (this.done || this.isOpen ? clearInterval(this.again) : go()), AGAIN);
  }
  private gather(kind: Signal['kind'], id: number, name: string): Promise<Signal> {
    const pc = this.pc;
    return new Promise((yes, no) => {
      const began = performance.now(), look = () => {
        const sdp = pc.localDescription?.sdp ?? '', some = sdp.split(/\r?\n/).some((l) => l.startsWith('a=candidate') && pathOf(l)), t = performance.now() - began;
        if (this.done) { clearInterval(timer); no(new Error('stopped')); } else if (some && (pc.iceGatheringState === 'complete' || t > ENOUGH)) { clearInterval(timer); try { yes(fromSdp(sdp, kind, id, name)); } catch (e) { no(e as Error); } } else if (pc.iceGatheringState === 'complete' || t > LONGEST) { clearInterval(timer); no(new Error('no network')); }
      }, timer = window.setInterval(look, 100);
    });
  }
  text(s: string) { if (this.events.readyState !== 'open' || s.length > MAX_TEXT) return; if (this.events.bufferedAmount > 1 << 18) return this.lost(); try { this.events.send(s); } catch { /* closing */ } }
  // When the line is slow, old places are not worth queueing.
  fast(b: Uint8Array<ArrayBuffer>) { if (this.moves.readyState !== 'open' || this.moves.bufferedAmount > 2000) return; try { this.moves.send(b); } catch { /* closing */ } }
  private lost() { if (this.done) return; const was = this.isOpen; this.close(); if (was) this.onclose(); }
  /** A last message may still be on its way, so hang up a moment later. */
  close() { if (this.done) return; this.done = true; clearInterval(this.again); this.ontext = this.onfast = () => {}; window.setTimeout(() => this.pc.close(), this.isOpen ? 400 : 0); }
}
