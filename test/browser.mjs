// A DM and seven phones in real browsers, with the real server running locally. Needs Chrome.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
import os from 'node:os'; import { spawn } from 'node:child_process'; import pw from 'playwright';
const root = path.resolve(import.meta.dirname, '..'), shots = path.join(root, 'shots'); fs.mkdirSync(shots, { recursive: true });
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/json', '.png': 'image/png' };
const web = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(b); }); }).listen(8123);
// The real server code, run locally by wrangler with throwaway storage.
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dgh-')); let server;
const serve = async () => { server = spawn(process.execPath, [path.join(root, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', '8788', '--persist-to', data], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }); let log = ''; for (const s of [server.stdout, server.stderr]) s.on('data', d => { log += d; if (/ERROR|Uncaught/.test(d)) console.log('server:', String(d).slice(0, 600)); }); for (let i = 0; i < 120; i++) { try { if ((await fetch('http://localhost:8788/api/status')).ok) return; } catch {} await new Promise(r => setTimeout(r, 250)); } throw new Error('server did not start\n' + log); };
const stopServer = () => new Promise(r => { server.once('exit', r); server.kill('SIGTERM'); });
await serve();
const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errors = [];
const open = async (name, hash, size, extra = {}) => { const c = await browser.newContext({ viewport: size, ...extra }); await c.addInitScript(() => { globalThis.DGH_SERVER = 'http://localhost:8788'; }); await c.route(/fonts\.g/, r => (process.env.FONTS ? r.continue() : r.abort())); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|status of 4|WebSocket/.test(m.text())) errors.push(name + ': ' + m.text()); }); await p.goto('http://localhost:8123/' + hash); return p; };
const shot = (p, n) => p.screenshot({ path: path.join(shots, n + '.png') });
const btn = (p, name, o = {}) => p.getByRole('button', { name, ...o });
const fits = async (p, n) => { const [a, b] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(a <= b, `${n} is wider than the screen: ${a} > ${b}`); };
const phone = { width: 375, height: 760 };
try {
  const dm = await open('dm', '', { width: 1280, height: 860 }); await dm.getByLabel('DM password').fill('short'); await btn(dm, 'Set password').click(); await dm.getByText('Use at least 10 characters.').waitFor(); await shot(dm, 'home');
  await dm.getByLabel('DM password').fill('ash road forever'); await btn(dm, 'Set password').click(); await btn(dm, 'New campaign or one-shot').waitFor();
  await btn(dm, 'New campaign or one-shot').click(); await btn(dm, 'Create game').click(); await dm.getByText('Give the game a name.').waitFor(); await shot(dm, 'error'); await dm.getByLabel('Name', { exact: true }).fill('Ash Road'); await btn(dm, 'Create game').click();
  const code = (await dm.locator('.huge.code').textContent()).trim(); assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const names = ['Jake', 'Mia', 'Sam', 'Ana', 'Lee', 'Kit', 'Bo'], P = {};
  await Promise.all(names.map(async n => { const p = P[n] = await open(n, n === 'Mia' ? '#' + code : '', phone);
    if (n !== 'Mia') { await p.getByLabel('Room code').fill(code.toLowerCase()); await btn(p, 'Join', { exact: true }).click(); }
    await btn(p, 'Make a character').click(); await p.getByLabel('Character name').fill(n); await p.getByLabel('Level').fill('5'); await p.getByLabel('Wisdom').fill('16'); await p.getByLabel('Hit points').fill('40'); await btn(p, 'Perception').click(); if (n === 'Jake') await shot(p, 'new-character');
    await btn(p, 'Create character').click(); await p.locator('.top h1', { hasText: n }).waitFor(); }));
  console.log('seven phones joined');
  // Roll prompt with the player's own +6
  await btn(dm, 'Jake', { exact: true }).click(); await dm.getByLabel('DC (only you see it)').fill('15'); await btn(dm, 'Ask for the roll').click();
  const J = P.Jake; await J.getByText('Roll a d20 and add +6.').waitFor(); await shot(J, 'prompt'); assert.equal(await P.Mia.locator('dialog').count(), 0);
  await J.getByLabel('Number on your d20').fill('11'); await btn(J, 'Send to the DM').click(); await dm.locator('.result.pass', { hasText: '17' }).waitFor();
  await J.locator('dialog').waitFor({ state: 'detached' });
  // Secret note
  await dm.getByLabel('Secret note').fill('You alone hear whispering.'); await btn(dm, 'Send secret note').click(); await J.getByText('You alone hear whispering.').waitFor(); await shot(J, 'secret'); assert.equal(await P.Mia.locator('dialog').count(), 0); await btn(J, "I've read it").click();
  // Items
  await btn(dm, 'Party', { exact: true }).click(); await dm.locator('.foldhead', { hasText: 'Jake' }).click(); await btn(dm, 'Give an item').click(); await dm.locator('dialog').getByLabel('Name', { exact: true }).fill('Potion of Healing'); await dm.getByLabel('This is a potion').check(); await shot(dm, 'give'); await btn(dm, 'Give item').click();
  await btn(J, /^Bag/).click(); await J.getByText('You received Potion of Healing.').waitFor(); await btn(J, 'Got it').click();
  // Fight
  await btn(dm, 'Add monsters').click(); await dm.getByLabel('Name', { exact: true }).fill('Goblin'); await dm.getByLabel('How many').fill('2'); await btn(dm, 'Add to the table').click(); await btn(dm, 'Call for initiative').click();
  await Promise.all(names.map(async (n, i) => { await P[n].getByLabel('Number on your d20').fill(String(20 - i)); await btn(P[n], 'Send to the DM').click(); }));
  await dm.getByText('Everyone is in').waitFor(); await dm.getByLabel('Initiative for Jake').fill('40'); await dm.keyboard.press('Enter'); await btn(dm, 'Start round 1').click();
  await btn(J, 'Start my turn').waitFor(); await J.waitForTimeout(700); await shot(J, 'yourturn'); await btn(J, 'Start my turn').click();
  await btn(J, 'Add a weapon').click(); await J.getByLabel('Start from').selectOption('Maul'); await btn(J, 'Save weapon').click(); await J.getByText('Topple.').waitFor();
  await J.getByLabel('Distance to Goblin 1 in feet').fill('30'); await J.keyboard.press('Enter');
  await btn(J, /^Maul/).click(); await J.getByLabel('Target').selectOption({ label: 'Goblin 1, 30 ft' }); await J.getByLabel('Number on your d20').fill('15'); await shot(J, 'attack'); await btn(J, 'Send attack').click(); await J.getByLabel('Total damage').fill('4'); await btn(J, 'Send damage').click();
  await btn(dm, /^Ask/).click(); await btn(dm, 'Apply 4').click(); await J.getByText('Hurt', { exact: false }).first().waitFor();
  await btn(J, 'Bag', { exact: true }).click(); await btn(J, 'Use').click(); await J.getByLabel('Roll 2d4+2').fill('6'); await shot(J, 'potion'); await btn(J, 'Drink').click(); await btn(J, 'Fight', { exact: true }).click(); await J.locator('.actions [aria-pressed=true]', { hasText: 'Bonus action' }).waitFor(); await shot(J, 'fight'); await shot(dm, 'dm-wide');
  await btn(J, 'End my turn').click(); await J.locator('.turn h2', { hasText: "'s turn" }).waitFor();
  await btn(J, 'Sheet', { exact: true }).click(); await J.screenshot({ path: path.join(shots, 'sheet.png'), fullPage: true });
  // Rules, sessions
  await btn(dm, 'Rules', { exact: true }).click(); await btn(dm, 'Write a rule').click(); await dm.getByLabel('Title').fill('Flanking'); await dm.getByLabel('What it does').fill('+2 to hit'); await btn(dm, 'Save', { exact: true }).click(); await shot(dm, 'rules');
  await btn(dm, 'Sessions', { exact: true }).click(); await btn(dm, 'Start a session summary').click(); await dm.getByLabel('What happened').fill('They met on the ash road.'); await dm.getByLabel('Share the written summary with players').check();
  const M = P.Mia; if (await btn(M, 'Start my turn').count()) await btn(M, 'Start my turn').click(); await btn(M, 'Notes', { exact: true }).click(); await M.getByText('Flanking').waitFor(); await btn(M, /Session 1/).click(); await M.getByText('They met on the ash road.').waitFor(); await shot(M, 'notes');
  // The server restarts: everyone comes back, and nothing is lost
  await stopServer(); await M.getByText('Reconnecting').waitFor(); await serve(); await M.getByText('Reconnecting').waitFor({ state: 'detached', timeout: 20000 }); await dm.getByText('Reconnecting').waitFor({ state: 'detached', timeout: 20000 }); await btn(dm, 'Next turn').click();
  // The DM's screen closes: the game goes on, and a player's change is kept
  const url = dm.url(); await dm.goto('about:blank'); await btn(M, /Hit points/).click(); await M.getByLabel('Amount for Mia').fill('5'); await btn(M, 'Damage', { exact: true }).click(); await M.locator('.huge', { hasText: '35' }).waitFor(); await btn(M, 'Close').click();
  await dm.goto(url); await dm.locator('.entry', { hasText: 'Mia' }).getByText('35').waitFor(); await M.reload(); await M.locator('.hp b', { hasText: '35' }).waitFor(); console.log('server restart and DM away: nothing lost');
  // Voice note, stored online
  await btn(dm, 'Sessions', { exact: true }).click(); await btn(dm, /Session 1/).click(); await btn(dm, 'Record a voice note').click(); await dm.waitForTimeout(1500); await btn(dm, /Stop recording/).click(); await btn(dm, /Play voice note/).waitFor();
  // Backup, then a one-shot that copies the rules
  await btn(dm, 'Game', { exact: true }).click(); const dl = dm.waitForEvent('download'); await btn(dm, 'Download a backup').click(); const file = await (await dl).path(); assert.ok(Object.values(JSON.parse(fs.readFileSync(file)).games[0].clips)[0].data.length > 500);
  await btn(dm, 'Switch game').click(); await btn(dm, 'New campaign or one-shot').click(); await dm.getByLabel('Name', { exact: true }).fill('Winter one-shot'); await dm.getByLabel('Type').selectOption('oneshot'); await dm.getByLabel('Rules to start from').selectOption({ label: 'Copy from Ash Road' }); await btn(dm, 'Create game').click(); await btn(dm, 'Rules', { exact: true }).click(); await dm.getByText('Flanking').waitFor();
  // A second DM device: wrong password refused, then the same games, live on both
  const tablet = await open('tablet', '', { width: 820, height: 1180 }); await tablet.getByLabel('DM password').fill('wrong password'); await btn(tablet, 'Sign in').click(); await tablet.getByText("That password isn't right.").waitFor(); await tablet.getByLabel('DM password').fill('ash road forever'); await btn(tablet, 'Sign in').click(); await btn(tablet, /Ash Road/).click(); await tablet.locator('.entry', { hasText: 'Mia' }).getByText('35').waitFor(); await shot(tablet, 'dm-tablet');
  await btn(tablet, 'Sessions', { exact: true }).click(); await btn(tablet, /Session 1/).click(); await btn(tablet, /Play voice note/).click(); await tablet.locator('audio').waitFor(); console.log('second DM device: signed in, same game, voice note plays');
  // Strangers get nothing
  const api = (p, o = {}) => fetch('http://localhost:8788/api/' + p, o).then(async r => [r.status, await r.text()]), raw = code.replace('-', '');
  for (const [p, m] of [['games', 'GET'], ['games', 'POST'], ['games/' + raw, 'DELETE'], [`games/${raw}/export`, 'GET'], [`games/${raw}/audio/abc`, 'GET']]) assert.equal((await api(p, { method: m }))[0], 401, p);
  assert.equal((await api('claim', { method: 'POST', body: '{"password":"let me in please"}' }))[0], 400); assert.equal((await api('status', { headers: { Origin: 'https://evil.example' } }))[0], 403);
  const said = await new Promise(r => { const w = new WebSocket(`ws://localhost:8788/api/games/${raw}/ws`), got = []; w.onopen = () => { w.send(JSON.stringify({ t: 'act', n: 'a'.repeat(32), op: 'combat.end' })); w.send(JSON.stringify({ t: 'hi', role: 'dm', token: 'f'.repeat(64) })); }; w.onmessage = e => got.push(JSON.parse(e.data).t); w.onclose = () => r(got.join()); }); assert.equal(said, 'signIn');
  // Games and backups from before saves were online
  const before = JSON.parse(fs.readFileSync(file)).games[0], clip = Object.keys(before.clips)[0]; before.state.name = 'Old Keep'; before.state.code = 'ABCDEFGH'; const bak = path.join(data, 'old.json'); fs.writeFileSync(bak, JSON.stringify({ app: 'dnd-game-helper', v: 1, games: [{ ...before, hostKey: {}, updatedAt: 1 }] }));
  await btn(dm, 'Game', { exact: true }).click(); await btn(dm, 'Switch game').click(); await dm.getByText('Ash Road').waitFor();
  await dm.evaluate(([g, id]) => new Promise(ok => { const r = indexedDB.open('dnd-game-helper', 1); r.onupgradeneeded = () => { r.result.createObjectStore('games'); r.result.createObjectStore('audio'); }; r.onsuccess = () => { const t = r.result.transaction(['games', 'audio'], 'readwrite'); t.objectStore('games').put({ state: g.state, claims: g.claims, hostKey: {}, updatedAt: 1 }, 'ABCDEFGH'); t.objectStore('audio').put({ mime: 'audio/webm', bytes: new Uint8Array(3e6).buffer }, id); t.oncomplete = () => { r.result.close(); ok(); }; }; }), [before, clip]);
  await dm.reload(); await dm.getByText('Old Keep is saved only on this device.').waitFor(); await shot(dm, 'move'); await btn(dm, 'Move online').click(); await btn(dm, /Old Keep/).waitFor(); await dm.reload(); await btn(dm, /Old Keep/).waitFor(); assert.equal(await dm.getByText('only on this device').count(), 0);
  await dm.locator('input[type=file]').setInputFiles(bak); await btn(dm, /Old Keep \(backup\)/).waitFor(); await shot(dm, 'games'); await btn(dm, /^Old Keep(?! \()/).click(); await dm.locator('.entry', { hasText: 'Mia' }).getByText('35').waitFor(); await btn(dm, 'Sessions', { exact: true }).click(); await btn(dm, /Session 1/).click(); await btn(dm, /Play voice note/).click(); await dm.locator('audio').waitFor();
  // A phone that joined the old game keeps its character
  await M.goto('http://localhost:8123/'); await M.evaluate(() => { const s = JSON.parse(localStorage.seats), x = Object.values(s)[0]; s.ABCDEFGH = { ...x, code: 'ABCDEFGH' }; localStorage.seats = JSON.stringify(s); }); await M.goto('http://localhost:8123/#ABCDEFGH'); await M.locator('.top h1', { hasText: 'Mia' }).waitFor(); console.log('old games and backups move over, seats kept');
  await btn(dm, 'Game', { exact: true }).click(); await btn(dm, 'Delete this game for good').click(); await btn(dm, 'Tap again to confirm').click(); await M.getByText("There's no game with the code").waitFor(); await M.goto('http://localhost:8123/#' + code); await M.locator('.top h1', { hasText: 'Mia' }).waitFor();
  await fits(tablet, 'tablet'); await tablet.setViewportSize({ width: 360, height: 740 }); for (const t of ['Fight', /^Ask/, 'Party', 'Sessions', 'Rules']) { await btn(tablet, t, typeof t === 'string' ? { exact: true } : {}).click(); await fits(tablet, 'DM phone ' + t); await shot(tablet, 'dm-phone-' + String(t).replace(/\W/g, '')); }
  await M.setViewportSize({ width: 320, height: 640 }); for (const t of ['Fight', 'Sheet', 'Bag', 'Notes']) { await btn(M, t, { exact: true }).click(); await fits(M, 'player ' + t); }
  const s = await open('sample', '#sample', phone); await btn(s, 'Call for initiative').click(); await btn(s, /^Thorn/).first().click(); await s.getByText('Roll a d20 and add +4.').waitFor(); await fits(s, 'sample'); await shot(s, 'sample');
  assert.deepEqual(errors, []); console.log('all good');
} catch (e) { console.error(e.message, '\nPAGE ERRORS', errors.slice(0, 8)); process.exitCode = 1; let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, 'fail' + i++).catch(() => {}); }
await browser.close(); web.close(); await stopServer(); fs.rmSync(data, { recursive: true, force: true }); setTimeout(() => process.exit(), 300);
