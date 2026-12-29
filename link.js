// The site's side of the conversation with the server.
import { SERVER } from './config.js';
import { randomToken } from './codes.js';

let dmToken; try { dmToken = localStorage.getItem('dm-token'); } catch {}
export const dm = {
  get token() { return dmToken; },
  set token(t) { dmToken = t; try { t ? localStorage.setItem('dm-token', t) : localStorage.removeItem('dm-token'); } catch {} },
};
export async function call(method, path, body) {
  let r;
  try {
    const blob = body instanceof Blob;
    r = await fetch(SERVER + '/api/' + path, { method, body: blob ? body : body && JSON.stringify(body), headers: { ...(dmToken && { Authorization: 'Bearer ' + dmToken }), ...(body && { 'Content-Type': blob ? body.type || 'audio/mp4' : 'application/json' }) } });
  } catch { throw new Error("Couldn't reach the server. Check your connection, then try again."); }
  if (r.ok) return /json/.test(r.headers.get('Content-Type')) ? r.json() : r.blob();
  const x = await r.json().catch(() => ({})); if (x.signIn) dm.token = null;
  throw new Error(x.error || 'The server had a problem. Try again in a moment.');
}

// A live seat at one game. status: connecting | live | gone | signIn
export class Link {
  constructor({ code, role, token }, onChange) { Object.assign(this, { code, role, token, onChange }); this.status = 'connecting'; this.view = null; this.waiting = new Map(); this.fails = 0; }
  start() {
    this.wake = () => { if (document.visibilityState === 'visible') { if (this.ws?.readyState === 1) this.ping(); else this.open(); } };
    document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake);
    this.beat = setInterval(() => this.ping(), 20000); this.open();
  }
  close() { this.closed = true; clearInterval(this.beat); clearTimeout(this.again); clearTimeout(this.pong); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); this.ws?.close(); for (const w of this.waiting.values()) clearTimeout(w.timer); this.waiting.clear(); }
  set(status) { if (status !== this.status) { this.status = status; this.onChange(); } }
  open() {
    if (this.closed || ['gone', 'signIn'].includes(this.status)) return;
    clearTimeout(this.again); clearTimeout(this.pong); const old = this.ws; if (old) { old.onclose = old.onmessage = null; old.close(); }
    const ws = this.ws = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/api/games/${this.code}/ws`), stuck = setTimeout(() => lost(), 10000);
    const lost = () => { clearTimeout(stuck); if (ws !== this.ws || this.closed || ['gone', 'signIn'].includes(this.status)) return; ws.onclose = ws.onmessage = null; ws.close(); this.set('connecting'); clearTimeout(this.again); this.again = setTimeout(() => this.open(), Math.min(10000, 500 * 2 ** this.fails++)); };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', role: this.role, token: this.token }));
    ws.onclose = lost; this.lost = lost;
    ws.onmessage = e => {
      clearTimeout(this.pong); if (e.data === 'pong') return;
      const m = JSON.parse(e.data);
      if (m.t === 'sessions') { this.sessions = m.sessions; if (this.view) { this.view = { ...this.view, sessions: m.sessions }; this.onChange(); } }
      else if (m.t === 'view') {
        clearTimeout(stuck); this.fails = 0; this.view = this.role === 'dm' ? { ...m.view, sessions: this.sessions || [] } : m.view;
        if (this.status !== 'live') { this.status = 'live'; for (const w of this.waiting.values()) ws.send(w.text); }
        this.onChange();
      } else if (m.t === 'reply') { const w = this.waiting.get(m.n); if (w) { this.waiting.delete(m.n); clearTimeout(w.timer); m.ok ? w.resolve(m.data) : w.reject(new Error(m.error)); } }
      else if (m.t === 'gone' || m.t === 'signIn') { clearTimeout(stuck); if (m.t === 'signIn') dm.token = null; this.set(m.t); }
    };
  }
  ping() { if (this.ws?.readyState !== 1 || this.status !== 'live') return; this.ws.send('ping'); clearTimeout(this.pong); const lost = this.lost; this.pong = setTimeout(() => lost(), 6000); }
  // Sent again after a dropped connection; the server ignores one it has already done.
  act(op, args) {
    if (this.status !== 'live') return Promise.reject(new Error("You're offline, so that wasn't saved. Try again when you're back."));
    const n = randomToken(), text = JSON.stringify({ t: 'act', n, op, args });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiting.delete(n); reject(new Error("The server didn't answer, so check whether that was saved.")); }, 15000);
      this.waiting.set(n, { resolve, reject, timer, text }); try { this.ws.send(text); } catch {}
    });
  }
}
