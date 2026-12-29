// A player's phone: finds the DM's device, then shows what it sends and passes on what the player does.
import { roomFrom, pairKey, publicPart, newKeyPair, seal, open, randomToken, toB64, fromB64, canZip } from './crypto.js';
import { Relay } from './relay.js';

export class Guest {
  // seat: {code, token, hostPub?}. keep(seat) stores it.
  constructor(seat, keep, onChange) {
    this.seat = seat; this.keep = keep; this.onChange = onChange;
    this.cid = randomToken(); this.view = null; this.rev = 0; this.waiting = new Map(); this.lastBeat = 0; this.status = 'connecting';
  }
  async start() {
    [this.room, this.mine] = await Promise.all([roomFrom(this.seat.code), newKeyPair()]);
    if (this.closed) return;
    const t = this.room.topic;
    this.relay = new Relay([t + '/all', t + '/p/' + this.cid], (topic, b) => this.receive(topic, b).catch(console.error), n => { this.up = n; if (n) this.look(); this.check(); });
    this.timer = setInterval(() => this.check(), 2000);
    this.wake = () => { if (document.visibilityState === 'visible') this.look(); };
    document.addEventListener('visibilitychange', this.wake);
  }
  close() { this.closed = true; clearInterval(this.timer); document.removeEventListener('visibilitychange', this.wake); this.relay?.close(); for (const w of this.waiting.values()) { clearInterval(w.timer); w.reject(new Error('You left the game.')); } this.waiting.clear(); }
  async look() { if (this.relay) this.relay.send(this.room.topic + '/host', await seal(this.room.key, { t: 'who' })); }
  check() {
    const quiet = Date.now() - this.lastBeat, s = !this.up ? 'connecting' : quiet < 20000 && this.view ? 'live' : 'waiting';
    if (s !== this.status) { this.status = s; this.onChange(); }
    if (this.up && quiet > 8000) this.look();
  }
  async box(value) { return toB64(await seal(this.key, value)); }
  async receive(topic, bytes) {
    if (topic.endsWith('/all')) {
      const m = await open(this.room.key, bytes); if (m?.t !== 'beacon') return;
      const pub = publicPart(m.pub);
      // Trust the first DM device this seat met, and ignore anyone else who knows the code.
      if (!this.seat.hostPub) { this.seat.hostPub = pub; this.keep(this.seat); }
      else if (this.seat.hostPub.x !== pub.x || this.seat.hostPub.y !== pub.y) return;
      this.lastBeat = Date.now();
      this.key ||= await pairKey(this.mine, pub);
      if (m.sid !== this.sid || !this.view) {
        if (m.sid !== this.sid) this.rev = 0;
        this.sid = m.sid;
        this.relay.send(this.room.topic + '/host', await seal(this.room.key, { t: 'hello', cid: this.cid, pub: publicPart(this.mine), box: await this.box({ token: this.seat.token, zip: canZip }) }));
      } else await this.post({ t: 'here', rev: this.rev });
      return this.check();
    }
    if (!this.key) return;
    const m = await open(this.key, bytes); if (!m) return;
    this.lastBeat = Date.now();
    if (m.t === 'view') { if (m.rev > this.rev) { this.rev = m.rev; this.view = m.view; this.check(); this.onChange(); } }
    else if (m.t === 'reply') { const w = this.waiting.get(m.n); if (w) { this.waiting.delete(m.n); clearInterval(w.timer); m.ok ? w.resolve(m.data) : w.reject(new Error(m.error)); } }
  }
  async post(x) { this.relay.send(this.room.topic + '/host', await seal(this.room.key, { t: 'box', cid: this.cid, box: await this.box(x) })); }
  act(op, args) {
    if (!this.key || this.status !== 'live') return Promise.reject(new Error("The DM's screen isn't connected, so that wasn't saved. Try again in a moment."));
    const n = randomToken();
    return new Promise((resolve, reject) => {
      let tries = 0; const go = () => {
        if (tries++ > 5) { clearInterval(timer); this.waiting.delete(n); return reject(new Error("The DM's screen didn't answer. Check that it's open, then try again.")); }
        this.post({ t: 'act', n, op, args }).catch(() => {});
      };
      const timer = setInterval(go, 2000); this.waiting.set(n, { resolve, reject, timer }); go();
    });
  }
}
