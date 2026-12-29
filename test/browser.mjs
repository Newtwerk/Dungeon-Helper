// A DM and seven phones in real browsers, talking through a local relay. Needs Chrome.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
import { WebSocketServer, createWebSocketStream } from 'ws'; import * as A from 'aedes'; import pw from 'playwright';
const root = path.resolve(import.meta.dirname, '..'), shots = path.join(root, 'shots'); fs.mkdirSync(shots, { recursive: true });
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/json', '.png': 'image/png' };
const web = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(b); }); }).listen(8123);
const broker = A.Aedes?.createBroker ? await A.Aedes.createBroker() : new (A.Aedes || A.default)(); let relayed = 0, plain = 0;
broker.on('publish', p => { if (p.topic.startsWith('dgh1')) { relayed += p.payload.length; if (/Goblin|Jake|secret/.test(p.payload.toString('latin1'))) plain++; } });
const mqttPort = n => { const w = new WebSocketServer({ port: n, handleProtocols: () => 'mqtt' }); w.on('connection', s => broker.handle(createWebSocketStream(s))); return w; };
const relays = [mqttPort(9001), mqttPort(9002)];
const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
const open = async (name, hash, size, extra = {}) => { const c = await browser.newContext({ viewport: size, ...extra }); await c.addInitScript(() => { globalThis.DGH_RELAYS = ['ws://localhost:9001', 'ws://localhost:9002']; }); await c.route(/fonts\.g/, r => (process.env.FONTS ? r.continue() : r.abort())); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => errors.push(name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errors.push(name + ': ' + m.text()); }); await p.goto('http://localhost:8123/' + hash); return p; };
const shot = (p, n) => p.screenshot({ path: path.join(shots, n + '.png') });
const btn = (p, name, o = {}) => p.getByRole('button', { name, ...o });
const fits = async (p, n) => { const [a, b] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(a <= b, `${n} is wider than the screen: ${a} > ${b}`); };
const phone = { width: 375, height: 760 };
try {
  const dm = await open('dm', '', { width: 1280, height: 860 }); await shot(dm, 'home');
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
  // One relay down: the game goes on
  relays[0].clients.forEach(c => c.terminate()); relays[0].close(); await dm.waitForTimeout(300); await btn(dm, 'Next turn').click();
  await btn(M, /^Level|Hit points/).click(); await M.getByLabel('Amount for Mia').fill('5'); await btn(M, 'Damage', { exact: true }).click(); await M.locator('.huge', { hasText: '35' }).waitFor(); await btn(M, 'Close').click(); console.log('one relay down: still in sync');
  // DM reloads, and a phone reloads: both come back with everything
  await dm.reload(); await dm.getByText('Round 1').waitFor(); await M.reload(); await M.locator('.hp b', { hasText: '35' }).waitFor(); await btn(M, 'Sheet', { exact: true }).click(); await btn(M, /Hit points/).click(); await M.getByLabel('Amount for Mia').fill('1'); await btn(M, 'Heal', { exact: true }).click(); await M.locator('.huge', { hasText: '36' }).waitFor(); await btn(M, 'Close').click(); console.log('reloads: state kept');
  // Second tab refused, one-shot copies rules, switching
  const tab = await dm.context().newPage(); await tab.goto(dm.url()); await tab.getByText('already open in another tab').waitFor(); await tab.close();
  await btn(dm, 'Game', { exact: true }).click(); const dl = dm.waitForEvent('download'); await btn(dm, 'Back up this game').click(); const file = await (await dl).path(); await btn(dm, 'Switch game').click();
  await btn(dm, 'New campaign or one-shot').click(); await dm.getByLabel('Name', { exact: true }).fill('Winter one-shot'); await dm.getByLabel('Type').selectOption('oneshot'); await dm.getByLabel('Rules to start from').selectOption({ label: 'Copy from Ash Road' }); await btn(dm, 'Create game').click(); await btn(dm, 'Rules', { exact: true }).click(); await dm.getByText('Flanking').waitFor();
  await M.getByText('Waiting for the DM').waitFor({ timeout: 30000 }); console.log('player told when the DM screen is gone');
  // Backup restores on another device, and the phones find it there
  const tablet = await open('tablet', '', { width: 820, height: 1180 }); await tablet.locator('input[type=file]').setInputFiles(file); await btn(tablet, /Ash Road/).click(); await tablet.getByText('Round 1').waitFor(); await M.getByText('Waiting for the DM').waitFor({ state: 'detached', timeout: 30000 }); await shot(tablet, 'dm-tablet'); console.log('backup restored on a second device; phone reconnected');
  await fits(tablet, 'tablet'); await tablet.setViewportSize({ width: 360, height: 740 }); for (const t of ['Fight', /^Ask/, 'Party', 'Sessions', 'Rules']) { await btn(tablet, t, typeof t === 'string' ? { exact: true } : {}).click(); await fits(tablet, 'DM phone ' + t); await shot(tablet, 'dm-phone-' + String(t).replace(/\W/g, '')); }
  await M.setViewportSize({ width: 320, height: 640 }); for (const t of ['Fight', 'Sheet', 'Bag', 'Notes']) { await btn(M, t, { exact: true }).click(); await fits(M, 'player ' + t); }
  const s = await open('sample', '#sample', phone); await btn(s, 'Call for initiative').click(); await btn(s, /^Thorn/).first().click(); await s.getByText('Roll a d20 and add +4.').waitFor(); await fits(s, 'sample'); await shot(s, 'sample');
  assert.equal(plain, 0, 'readable text crossed the relay'); assert.deepEqual(errors.filter(e => !/WebSocket/.test(e)), []); console.log('all good; relayed', Math.round(relayed / 1024), 'KB');
} catch (e) { console.error(e.message, '\nPAGE ERRORS', errors.slice(0, 8)); process.exitCode = 1; let i = 0; for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, 'fail' + i++).catch(() => {}); }
await browser.close(); web.close(); relays.forEach(r => { r.clients.forEach(c => c.terminate()); r.close(); }); broker.close(); setTimeout(() => process.exit(), 300);
