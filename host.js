// The DM's device. It holds the game, checks every change, and sends each phone only what it may see.
import { apply, viewFor, addChar, GameError } from './engine.js';
import { roomFrom, pairKey, publicPart, seal, open, randomToken, fromB64 } from './crypto.js';
import { Relay } from './relay.js';

export const BEAT = 6000;

export class Host {
  // record: {state, hostKey, claims:{token: charId}}. save(record) stores it.
  constructor(record, save, onChange) {
    this.record = record; this.save = save; this.onChange = onChange;
    this.phones = new Map(); this.sid = randomToken().slice(0, 8); this.up = 0;
  }
  get state() { return this.record.state; }
  get online() { const cut = Date.now() - BEAT * 3.5; return [...new Set([...this.phones.values()].filter(p => p.seen > cut).map(p => this.record.claims[p.token]).filter(Boolean))].sort(); }
  view(who = { role: 'dm' }) { return viewFor(this.state, who, this.online); }

  async start() {
    this.room = await roomFrom(this.state.code);
    if (this.closed) return;
    this.relay = new Relay([this.room.topic + '/host'], (_, b) => this.receive(b).catch(console.error), n => { this.up = n; if (n) this.beacon(); this.onChange(); });
    this.timer = setInterval(() => this.beacon(), BEAT);
  }
  close() { this.closed = true; clearInterval(this.timer); clearTimeout(this.pushTimer); this.relay?.close(); }

  act(op, args, who = { role: 'dm' }) {
    const claims = this.record.claims, freed = who.role === 'dm' && (op === 'char.release' || op === 'char.remove');
    this.record.state = apply(this.state, who, op, args);
    if (freed) for (const t in claims) if (claims[t] === args.charId) delete claims[t];
    this.changed();
  }
  changed() { this.save(this.record); this.onChange(); clearTimeout(this.pushTimer); this.pushTimer = setTimeout(() => this.push(), 40); }

  async beacon() {
    if (!this.up) return;
    this.relay.send(this.room.topic + '/all', await seal(this.room.key, { t: 'beacon', sid: this.sid, pub: publicPart(this.record.hostKey) }));
    const now = this.online.join(); if (now !== this.lastOnline) { this.lastOnline = now; this.onChange(); this.push(); }
  }
  async receive(bytes) {
    const m = await open(this.room.key, bytes); if (!m) return;
    if (m.t === 'who') return this.beacon();
    if (typeof m.cid !== 'string' || !/^[0-9a-f]{32}$/.test(m.cid)) return;
    if (m.t === 'hello') {
      const key = await pairKey(this.record.hostKey, m.pub), inner = await open(key, fromB64(m.box));
      if (!inner || !/^[0-9a-f]{32}$/.test(inner.token)) return;
      if (this.phones.size > 60) for (const [k, p] of this.phones) if (p.seen < Date.now() - 60000) this.phones.delete(k);
      const phone = { cid: m.cid, key, token: inner.token, zip: !!inner.zip, seen: Date.now(), rev: 0, sent: '', replies: new Map() };
      this.phones.set(m.cid, phone);
      await this.pushTo(phone); return this.beacon();
    }
    const phone = this.phones.get(m.cid); if (!phone || m.t !== 'box') return;
    const x = await open(phone.key, fromB64(m.box)); if (!x) return;
    phone.seen = Date.now();
    if (x.t === 'here') { if (x.rev !== phone.rev) { phone.sent = ''; await this.pushTo(phone); } return; }
    if (x.t !== 'act') return;
    // A phone repeats a message until it hears back, so answer repeats without doing them twice.
    let reply = phone.replies.get(x.n);
    if (!reply) {
      try { reply = { ok: true, data: this.fromPhone(phone, x.op, x.args || {}) }; }
      catch (e) { if (!(e instanceof GameError)) console.error(e); reply = { ok: false, error: e instanceof GameError ? e.message : 'That did not work.' }; }
      phone.replies.set(x.n, reply); if (phone.replies.size > 50) phone.replies.delete(phone.replies.keys().next().value);
    }
    this.relay.send(this.room.topic + '/p/' + m.cid, await seal(phone.key, { t: 'reply', n: x.n, ...reply }, phone.zip));
  }
  fromPhone(phone, op, args) {
    const { claims } = this.record, mine = claims[phone.token];
    if (op === 'join') {
      if (mine && this.state.chars[mine]) return;
      let id = args.charId;
      if (args.char) { const next = structuredClone(this.state); id = addChar(next, args.char).id; this.record.state = next; }
      else if (!Object.hasOwn(this.state.chars, id)) throw new GameError('That character is no longer in this game.');
      else if (Object.values(claims).includes(id)) throw new GameError('Someone is already playing that character. The DM can free it from the Party tab.');
      claims[phone.token] = id; return void this.changed();
    }
    if (op === 'leave') { delete claims[phone.token]; return void this.changed(); }
    if (!mine || !this.state.chars[mine]) throw new GameError('Pick a character first.');
    if (op === 'session.read') return this.state.sessions.find(s => s.id === args.id && s.shared)?.text ?? 'The DM has taken this summary back.';
    this.act(op, args, { role: 'player', charId: mine });
  }
  lobby() {
    const taken = Object.values(this.record.claims);
    return { role: 'lobby', code: this.state.code, name: this.state.name, kind: this.state.kind, rules: this.state.rules,
      chars: Object.values(this.state.chars).map(c => ({ id: c.id, name: c.name, cls: c.cls, level: c.level, taken: taken.includes(c.id) })) };
  }
  async push() { await Promise.all([...this.phones.values()].map(p => this.pushTo(p))); }
  async pushTo(phone) {
    if (!this.up) return;
    const id = this.record.claims[phone.token];
    const view = (id && this.view({ role: 'player', charId: id })) || this.lobby(), text = JSON.stringify(view);
    if (text === phone.sent) return;
    phone.sent = text; const rev = ++phone.rev;
    this.relay.send(this.room.topic + '/p/' + phone.cid, await seal(phone.key, { t: 'view', rev, view }, phone.zip));
  }
}
