// One game. It checks every change, saves it, and sends each person only what they may see.
import { DurableObject } from 'cloudflare:workers';
import { apply, addChar, viewFor, newTable, cleanRules, GameError } from '../engine.js';

const CHUNK = 1024 * 1024, MAX_AUDIO = 40 * CHUNK;
const TOKEN = /^[0-9a-f]{32}$/;

export class Game extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sent = new WeakMap();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const core = await ctx.storage.get('core'); if (!core) return;
      const sessions = [...(await ctx.storage.list({ prefix: 'session:' })).values()].sort((a, b) => a.at - b.at);
      this.rec = { ...core, state: { ...core.state, sessions } }; this.saved = new Map(sessions.map(s => [s.id, JSON.stringify(s)]));
    });
  }

  /* ---------- saving ---------- */
  // Summaries are stored apart from the rest, so a long campaign doesn't rewrite its whole history on every hit point.
  async save(rec) {
    const { sessions, ...state } = rec.state, put = { core: { ...rec, state } }, now = new Map(sessions.map(s => [s.id, JSON.stringify(s)])), saved = this.saved || new Map();
    for (const s of sessions) if (saved.get(s.id) !== now.get(s.id)) put['session:' + s.id] = s;
    const drop = [...saved.keys()].filter(id => !now.has(id)).map(id => 'session:' + id), keys = Object.keys(put);
    await this.ctx.storage.transaction(async tx => {
      for (let i = 0; i < keys.length; i += 100) await tx.put(Object.fromEntries(keys.slice(i, i + 100).map(k => [k, put[k]])));
      for (let i = 0; i < drop.length; i += 100) await tx.delete(drop.slice(i, i + 100));
    });
    const clips = r => new Set((r?.state.sessions || []).flatMap(s => s.audio.map(a => a.id))), before = clips(this.rec), after = clips(rec);
    this.rec = rec; this.saved = now;
    for (const id of before) if (!after.has(id)) await this.dropAudio(id);
    const g = { code: rec.state.code, name: rec.state.name, kind: rec.state.kind, characters: Object.keys(rec.state.chars).length, sessions: sessions.length }, sum = JSON.stringify(g);
    if (sum !== this.listed) { await this.env.OFFICE.getByName('office').note({ ...g, at: Date.now() }); this.listed = sum; }
  }

  async create({ code, name, kind, rules, record, copy }) {
    if (this.rec) return { error: 'taken' };
    try {
      let state, claims = {};
      if (record) {
        state = { ...newTable({ code }), ...record.state, code, rules: cleanRules(record.state.rules) };
        if (copy) state.name = `${state.name} (backup)`.slice(0, 60);
        for (const [t, id] of Object.entries(record.claims || {})) if (TOKEN.test(t) && Object.hasOwn(state.chars, id)) claims[t] = id;
        state.sessions = state.sessions.slice(0, 300).map(s => ({ ...s, audio: s.audio || [] }));
        JSON.stringify([viewFor(state, { role: 'dm' }), ...Object.keys(state.chars).map(charId => viewFor(state, { role: 'player', charId }))]);
      } else state = newTable({ code, name, kind, rules });
      await this.save({ state, claims, recent: [] }); return { ok: true };
    } catch (e) { console.error(e); return { error: "That game couldn't be read, so nothing was changed." }; }
  }
  rules() { return this.rec?.state.rules || null; }
  export() { return this.rec ? { state: this.rec.state, claims: this.rec.claims, updatedAt: Date.now() } : null; }
  async destroy() {
    for (const ws of this.ctx.getWebSockets()) { this.tell(ws, { t: 'gone' }); ws.close(4004, 'deleted'); }
    this.rec = undefined; this.saved = undefined; this.listed = undefined; await this.ctx.storage.deleteAll();
  }

  /* ---------- voice notes and connections ---------- */
  async fetch(req) {
    const url = new URL(req.url), parts = url.pathname.split('/');
    if (parts.at(-1) === 'ws') {
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server); return new Response(null, { status: 101, webSocket: client });
    }
    const id = parts.at(-1); if (!this.rec) return Response.json({ error: 'That game is gone.' }, { status: 404 });
    if (req.method === 'PUT') {
      if (Number(req.headers.get('Content-Length')) > MAX_AUDIO) return Response.json({ error: 'That recording is too long to save.' }, { status: 413 });
      const bytes = new Uint8Array(await req.arrayBuffer()), sessionId = url.searchParams.get('session');
      if (!bytes.length || bytes.length > MAX_AUDIO) return Response.json({ error: 'That recording is empty or too long to save.' }, { status: 413 });
      const known = this.rec.state.sessions.some(s => s.audio.some(a => a.id === id));
      const n = Math.ceil(bytes.length / CHUNK), mime = /^audio\/[\w.+-]+/.exec(req.headers.get('Content-Type') || '')?.[0] || 'audio/mp4';
      for (let i = 0; i < n; i++) await this.ctx.storage.put(`audio:${id}:${String(i).padStart(3, '0')}`, bytes.slice(i * CHUNK, (i + 1) * CHUNK));
      await this.ctx.storage.put('audioinfo:' + id, { mime, n });
      if (!known) try { await this.change({ role: 'dm' }, 'session.addAudio', { id: sessionId, audio: { id, sec: url.searchParams.get('sec') } }); }
      catch (e) { await this.dropAudio(id); return Response.json({ error: e.message }, { status: 400 }); }
      return Response.json({});
    }
    if (req.method === 'GET') {
      const info = await this.ctx.storage.get('audioinfo:' + id); if (!info) return Response.json({ error: 'That recording is gone.' }, { status: 404 });
      const chunks = []; for (let i = 0; i < info.n; i++) chunks.push(await this.ctx.storage.get(`audio:${id}:${String(i).padStart(3, '0')}`));
      return new Response(new Blob(chunks), { headers: { 'Content-Type': info.mime, 'X-Content-Type-Options': 'nosniff' } });
    }
    return Response.json({ error: 'Not found.' }, { status: 404 });
  }
  async dropAudio(id) { await this.ctx.storage.delete([...(await this.ctx.storage.list({ prefix: `audio:${id}:` })).keys(), 'audioinfo:' + id].slice(0, 120)); }

  tell(ws, x) { try { ws.send(JSON.stringify(x)); } catch {} }
  who(ws) {
    const a = ws.deserializeAttachment(); if (!a) return null;
    if (a.role === 'dm') return { role: 'dm' };
    const charId = this.rec?.claims[a.token]; return charId && this.rec.state.chars[charId] ? { role: 'player', charId } : { role: 'lobby' };
  }
  online() { return [...new Set(this.ctx.getWebSockets().filter(w => w.readyState === 1).map(w => this.who(w)?.charId).filter(Boolean))].sort(); }
  show(ws, online) {
    const who = this.who(ws); if (!who || !this.rec) return; const { state, claims } = this.rec, taken = Object.values(claims);
    const view = who.role !== 'lobby' ? viewFor(state, who, online) : { role: 'lobby', code: state.code, name: state.name, kind: state.kind, rules: state.rules, chars: Object.values(state.chars).map(c => ({ id: c.id, name: c.name, cls: c.cls, level: c.level, taken: taken.includes(c.id) })) };
    // The DM gets every summary in full, so those go separately and only when one changes.
    const was = this.sent.get(ws) || {}, now = {}; if (who.role === 'dm') { now.sessions = JSON.stringify({ t: 'sessions', sessions: view.sessions }); delete view.sessions; }
    now.view = JSON.stringify({ t: 'view', view });
    this.sent.set(ws, now); try { for (const k of ['sessions', 'view']) if (now[k] && now[k] !== was[k]) ws.send(now[k]); } catch {}
  }
  showAll() { const on = this.online(); for (const ws of this.ctx.getWebSockets()) this.show(ws, on); }

  async change(who, op, args, n) {
    const claims = { ...this.rec.claims }, state = apply(this.rec.state, who, op, args);
    if (who.role === 'dm' && (op === 'char.release' || op === 'char.remove')) for (const t in claims) if (claims[t] === args.charId) delete claims[t];
    await this.commit({ state, claims }, n);
  }
  async commit(next, n) { await this.save({ ...this.rec, ...next, recent: n ? [...this.rec.recent, n].slice(-150) : this.rec.recent }); this.showAll(); }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 300000) return ws.close(4000, 'bad message');
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'hi') {
      if (!this.rec) { this.tell(ws, { t: 'gone' }); return ws.close(4004, 'no such game'); }
      if (m.role === 'dm') { if (!(await this.env.OFFICE.getByName('office').knows(m.token))) { this.tell(ws, { t: 'signIn' }); return ws.close(4001, 'sign in'); } ws.serializeAttachment({ role: 'dm' }); }
      else { if (!TOKEN.test(m.token)) return ws.close(4000, 'bad message'); ws.serializeAttachment({ role: 'player', token: m.token }); }
      this.sent.delete(ws); return this.showAll();
    }
    const who = this.who(ws); if (m.t !== 'act' || !who || !this.rec) return;
    const n = TOKEN.test(m.n) ? m.n : null; if (!n) return;
    // A phone that lost its connection sends again. Don't do the same thing twice.
    if (this.rec.recent.includes(n)) return this.tell(ws, { t: 'reply', n, ok: true });
    try { const data = await this.handle(ws, who, String(m.op), m.args && typeof m.args === 'object' ? m.args : {}, n); this.tell(ws, { t: 'reply', n, ok: true, data }); }
    catch (e) { if (!(e instanceof GameError)) console.error(e); this.tell(ws, { t: 'reply', n, ok: false, error: e instanceof GameError ? e.message : "That wasn't saved. Try again." }); }
  }
  async handle(ws, who, op, args, n) {
    const { state, claims } = this.rec, { token } = ws.deserializeAttachment();
    if (who.role === 'dm') return this.change(who, op, args, n);
    if (op === 'join') {
      if (who.role === 'player') return;
      let next = state, id = args.charId;
      if (args.char && typeof args.char === 'object') { next = structuredClone(state); id = addChar(next, args.char).id; }
      else if (typeof id !== 'string' || !Object.hasOwn(state.chars, id)) throw new GameError('That character is no longer in this game.');
      else if (Object.values(claims).includes(id)) throw new GameError('Someone is already playing that character. The DM can free it from the Party tab.');
      return this.commit({ state: next, claims: { ...claims, [token]: id } }, n);
    }
    if (who.role !== 'player') throw new GameError('Pick a character first.');
    if (op === 'session.read') return state.sessions.find(s => s.id === args.id && s.shared)?.text ?? 'The DM has taken this summary back.';
    return this.change(who, op, args, n);
  }
  webSocketClose(ws) { try { ws.close(); } catch {} this.showAll(); }
  webSocketError() { this.showAll(); }
}
