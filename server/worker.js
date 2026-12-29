// The front door: checks who is asking, then hands the request to the right Durable Object.
//   Office  one per site: the DM password, signed-in devices, and the list of games.
//   Game    one per game: its saved state, its voice notes, and everyone connected to it.
import { Office } from './office.js';
import { Game } from './game.js';
import { newCode, cleanCode } from '../codes.js';
export { Office, Game };

const json = (x, status = 200) => Response.json(x, { status });
const LOCAL = /^http:\/\/localhost(:\d+)?$/;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin'), url = new URL(req.url);
    const known = !!origin && (env.SITES.split(',').includes(origin) || (LOCAL.test(origin) && LOCAL.test(url.origin)));
    let res;
    try { res = req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : origin && !known ? json({ error: 'This site may not use this server.' }, 403) : await route(req, env, url); }
    catch (e) { console.error(e); res = json({ error: 'The server had a problem. Try again in a moment.' }, 500); }
    if (res.webSocket || !known) return res;
    res = new Response(res.body, res);
    for (const [k, v] of [['Access-Control-Allow-Origin', origin], ['Vary', 'Origin'], ['Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE'], ['Access-Control-Allow-Headers', 'Authorization, Content-Type'], ['Access-Control-Max-Age', '86400']]) res.headers.set(k, v);
    return res;
  },
};

async function route(req, env, url) {
  const [api, what, code, part, id, ...rest] = url.pathname.split('/').filter(Boolean), is = (m, w) => req.method === m && what === w;
  if (!api) return new Response('Dungeon Helper server is running.');
  if (api !== 'api' || rest.length) return json({ error: 'Not found.' }, 404);
  const office = env.OFFICE.getByName('office'), game = c => env.GAME.getByName(c);
  const body = async () => { try { return (await req.json()) || {}; } catch { return {}; } };
  if (is('GET', 'status')) return json(await office.status());
  if (is('POST', 'claim') || is('POST', 'login')) { const r = await office.signIn(what, String((await body()).password ?? ''), req.headers.get('CF-Connecting-IP') || 'local'); return json(r, r.error ? 400 : 200); }
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (is('POST', 'logout')) { await office.signOut(token); return json({}); }
  if (what !== 'games') return json({ error: 'Not found.' }, 404);

  if (code && cleanCode(code) !== code) return json({ error: 'Not found.' }, 404);
  // Players and the DM both connect here, and say who they are in their first message.
  if (part === 'ws') return req.headers.get('Upgrade') === 'websocket' ? game(code).fetch(req) : json({ error: 'Not found.' }, 404);

  if (!(await office.knows(token))) return json({ error: 'Sign in again.', signIn: true }, 401);
  if (!code) {
    if (req.method === 'GET') return json({ games: await office.games() });
    if (req.method !== 'POST') return json({ error: 'Not found.' }, 404);
    const b = await body();
    if (b.record) {   // a game from a device or a backup file
      const from = cleanCode(b.record?.state?.code); if (from.length !== 8) return json({ error: "That isn't a saved game." }, 400);
      if (!b.copy) { const r = await game(from).create({ record: b.record, code: from }); if (r.error !== 'taken') return json(r.error ? r : { code: from }, r.error ? 400 : 200); return json({ code: from, exists: true }); }
      return create(game, { record: b.record, copy: true });
    }
    const rules = b.rulesFrom && cleanCode(b.rulesFrom).length === 8 ? await game(cleanCode(b.rulesFrom)).rules() : null;
    return create(game, { name: String(b.name || ''), kind: b.kind, rules });
  }
  if (!part && req.method === 'DELETE') { await game(code).destroy(); await office.forget(code); return json({}); }
  if (part === 'export' && req.method === 'GET') { const record = await game(code).export(); return record ? json({ record }) : json({ error: 'That game is gone.' }, 404); }
  if (part === 'audio' && /^[a-z0-9]{1,24}$/.test(id || '')) return game(code).fetch(req);
  return json({ error: 'Not found.' }, 404);
}
async function create(game, what) {
  for (let i = 0; i < 5; i++) { const code = newCode(), r = await game(code).create({ ...what, code }); if (r.error !== 'taken') return json(r.error ? r : { code }, r.error ? 400 : 200); }
  return json({ error: 'Could not make a room code. Try again.' }, 500);
}
