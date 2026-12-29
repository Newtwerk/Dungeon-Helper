import { DurableObject } from 'cloudflare:workers';
import { randomToken } from '../codes.js';

const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const slow = async (password, salt) => { const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, k, 256)); };
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; };

export class Office extends DurableObject {
  tries = new Map();
  async status() { return { claimed: !!this.env.DM_PASSWORD || !!(await this.ctx.storage.get('password')) }; }

  // 'claim' sets the password, and works only once. 'login' checks it.
  async signIn(how, password, ip) {
    const now = Date.now(), t = this.tries.get(ip);
    if (t && t.n >= 8 && now - t.at < 10 * 60000) return { error: 'Too many wrong passwords. Wait ten minutes, then try again.' };
    let saved = await this.ctx.storage.get('password');
    // A DM_PASSWORD secret in Cloudflare replaces the password and signs every device out.
    if (this.env.DM_PASSWORD) {
      const mark = await sha(this.env.DM_PASSWORD);
      if (saved?.mark !== mark) { const salt = randomToken(); saved = { salt, hash: await slow(this.env.DM_PASSWORD, salt), mark }; await this.ctx.storage.put({ password: saved, tokens: [] }); }
    }
    if (how === 'claim') {
      if (password.length < 10) return { error: 'Use at least 10 characters.' };
      const salt = randomToken(), hash = await slow(password, salt);
      if (saved || (await this.ctx.storage.get('password'))) return { error: 'A DM password is already set. Sign in with it.' };
      await this.ctx.storage.put('password', { salt, hash });
    } else if (!saved || !same(await slow(password, saved.salt), saved.hash)) {
      if (this.tries.size > 5000) this.tries.clear();
      const x = this.tries.get(ip); this.tries.set(ip, x && now - x.at < 10 * 60000 ? { n: x.n + 1, at: x.at } : { n: 1, at: now });
      return { error: "That password isn't right." };
    }
    const token = randomToken() + randomToken(), hash = await sha(token), tokens = (await this.ctx.storage.get('tokens')) || [];
    await this.ctx.storage.put('tokens', [...tokens, hash].slice(-40)); this.tries.delete(ip);
    return { token };
  }
  async knows(token) { return typeof token === 'string' && token.length === 64 && ((await this.ctx.storage.get('tokens')) || []).includes(await sha(token)); }

  async signOut(token) { const h = await sha(String(token)); await this.ctx.storage.put('tokens', ((await this.ctx.storage.get('tokens')) || []).filter(x => x !== h)); }

  async games() { return [...(await this.ctx.storage.list({ prefix: 'game:' })).values()].sort((a, b) => b.at - a.at); }
  async note(g) { await this.ctx.storage.put('game:' + g.code, g); }
  async forget(code) { await this.ctx.storage.delete('game:' + code); }
}
