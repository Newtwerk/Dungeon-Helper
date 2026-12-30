// Start screen, and the frame around a game: run one, join one, or try the sample.
import { html, render, useState, useEffect, useRef, useReducer, Input, Select, Sure, Dialog, Toasts, toast, tryTo, useAwake } from './ui.js';
import { newTable, apply, viewFor, cleanRules } from './engine.js';
import { newCode, cleanCode, showCode, newKeyPair, randomToken, toB64, fromB64 } from './crypto.js';
import { games, seats, sheets, audio, askToKeep } from './store.js';
import { Host } from './host.js';
import { Guest } from './guest.js';
import { DM } from './dm.js';
import { Player } from './player.js';
import { NewCharacter } from './create.js';
import { sampleTable } from './sample.js';

const linkTo = code => location.origin + location.pathname + '#' + code;
const go = hash => { location.hash = hash; };

function App() {
  const [hash, set] = useState(location.hash.slice(1));
  useEffect(() => { const f = () => { set(location.hash.slice(1)); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const code = cleanCode(hash);
  return html`${hash === 'sample' ? html`<${Sample} />` : hash.startsWith('dm-') ? html`<${Run} key=${hash} code=${cleanCode(hash.slice(3))} />` : code.length === 8 ? html`<${Join} key=${code} code=${code} />` : html`<${Home} />`}<${Toasts} />`;
}

/* ---------- start screen ---------- */
function Home() {
  const [mine, setMine] = useState([]), [taken, setTaken] = useState(seats.all()), [code, setCode] = useState(''), [make, setMake] = useState(false), file = useRef();
  const load = () => games.all().then(a => setMine(a.sort((x, y) => y.updatedAt - x.updatedAt))).catch(() => toast('This browser is blocking saved data, so games can’t be kept here. Private browsing often does this.', true));
  useEffect(() => { load(); }, []);
  const restore = async f => { if (!f) return; await tryTo(async () => { const n = await restoreBackup(f); await load(); toast(n ? `Restored ${n} ${n > 1 ? 'games' : 'game'}.` : 'This device already has the newest copy of every game in that file.'); }); };
  return html`<div class="home"><header><h1>Party screens for your game</h1><p>The DM runs the table. Everyone else follows along on their phone.</p></header><main>
    <section><h2>Join a game</h2><form onSubmit=${e => { e.preventDefault(); const c = cleanCode(code); c.length === 8 ? go(c) : toast('A room code has 8 letters and numbers.', true); }}><input class="die code" aria-label="Room code" placeholder="Room code" autocapitalize="characters" autocomplete="off" value=${code} onInput=${e => setCode(e.target.value.toUpperCase())} /><button class="main">Join</button></form>
      ${taken.length > 0 && html`<ul class="list">${taken.map(s => html`<li key=${s.code} class="item"><button type="button" class="name" onClick=${() => go(s.code)}><span>${s.name || showCode(s.code)}</span><small>${s.char ? 'Playing ' + s.char : 'Player'}</small></button><${Sure} onYes=${() => { seats.remove(s.code); setTaken(seats.all()); }}>Forget</${Sure}></li>`)}</ul>`}</section>
    <section><h2>Run a game</h2>${mine.length > 0 && html`<ul class="list">${mine.map(g => html`<li key=${g.state.code} class="item"><button type="button" class="name" onClick=${() => go('dm-' + g.state.code)}><span>${g.state.name}</span><small>${g.state.kind === 'oneshot' ? 'One-shot' : 'Campaign'}, ${Object.keys(g.state.chars).length} characters, ${g.state.sessions.length} sessions</small></button></li>`)}</ul>`}
      <div class="buttons"><button type="button" class="main" onClick=${() => setMake(true)}>New campaign or one-shot</button></div>
      <div class="buttons">${mine.length > 0 && html`<button type="button" onClick=${() => tryTo(() => backUp(mine))}>Back up all games</button>`}<button type="button" class="quiet" onClick=${() => file.current.click()}>Restore a backup</button><input ref=${file} type="file" accept=".json,application/json" hidden onChange=${e => { restore(e.target.files[0]); e.target.value = ''; }} /></div>
      <p class="hint">Games are saved on this device only. Back up after each session, because a phone or browser can clear a website's data.</p></section>
    <section><h2>Just looking?</h2><p>Play with a made-up party on this one device. You can switch between the DM and each player.</p><button type="button" onClick=${() => go('sample')}>Try the sample game</button></section>
  </main>${make && html`<${NewGame} mine=${mine} close=${() => setMake(false)} />`}</div>`;
}
function NewGame({ mine, close }) {
  const [name, setName] = useState(''), [kind, setKind] = useState('campaign'), [from, setFrom] = useState('');
  const make = () => tryTo(async () => {
    if (!name.trim()) throw new Error('Give the game a name.');
    const rules = mine.find(g => g.state.code === from)?.state.rules, code = newCode();
    await games.put({ state: newTable({ name, kind, code, rules }), hostKey: await newKeyPair(), claims: {}, updatedAt: Date.now() }); askToKeep(); go('dm-' + code);
  });
  return html`<${Dialog} title="New game" onClose=${close}><${Input} label="Name" value=${name} set=${setName} maxlength="60" /><${Select} label="Type" value=${kind} set=${setKind} options=${[['campaign', 'Campaign'], ['oneshot', 'One-shot']]} />
    <${Select} label="Rules to start from" value=${from} set=${setFrom} options=${[['', 'Standard 5e (2014)'], ...mine.map(g => [g.state.code, 'Copy from ' + g.state.name])]} /><p class="hint">Weapon mastery and your potion rules are always on. You can change everything else on the Rules tab, and other games won't be affected.</p><div class="buttons"><button type="button" class="main" onClick=${make}>Create game</button></div></${Dialog}>`;
}

/* ---------- backups ---------- */
async function backUp(list) {
  const out = [];
  for (const g of list) { const clips = {}; for (const s of g.state.sessions) for (const a of s.audio) { const x = await audio.get(a.id); if (x) clips[a.id] = { mime: x.mime, data: toB64(new Uint8Array(x.bytes)) }; } out.push({ ...g, clips }); }
  const d = new Date(), name = `dnd-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([JSON.stringify({ app: 'dnd-game-helper', v: 1, games: out })], name, { type: 'application/json' });
  if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Backup saved to your downloads.');
}
async function restoreBackup(f) {
  let x; try { x = JSON.parse(await f.text()); } catch {}
  if (x?.app !== 'dnd-game-helper' || !Array.isArray(x.games)) throw new Error("That file isn't a backup from this app.");
  let n = 0;
  for (const { clips, ...g } of x.games) {
    if (cleanCode(g?.state?.code).length !== 8 || !g.hostKey) continue;
    const here = await games.get(g.state.code); if (here && here.updatedAt >= g.updatedAt) continue;
    for (const id in clips || {}) await audio.put(id, { mime: clips[id].mime, bytes: fromB64(clips[id].data).buffer });
    g.state.rules = cleanRules(g.state.rules); await games.put(g); n++;
  }
  return n;
}

/* ---------- the DM's table ---------- */
function Run({ code }) {
  const [, redraw] = useReducer(x => x + 1, 0), host = useRef(), [problem, setProblem] = useState('');
  useAwake();
  useEffect(() => {
    let gone = false, unlock; const hold = new Promise(r => { unlock = r; });
    const begin = async () => {
      const rec = await games.get(code); if (gone) return;
      if (!rec) return setProblem("That game isn't saved on this device. If you have a backup, restore it from the start screen.");
      host.current = new Host(rec, r => { r.updatedAt = Date.now(); games.put(r).catch(() => toast('That change was not saved. This device may be out of space.', true)); }, redraw);
      redraw(); return host.current.start();
    };
    // Only one tab may run a game, or two copies would drift apart.
    if (navigator.locks) navigator.locks.request('game-' + code, { ifAvailable: true }, async lock => { if (gone) return; if (!lock) return setProblem('This game is already open in another tab. Use that one, or close it and reload this page.'); begin().catch(e => setProblem(e.message)); await hold; });
    else begin().catch(e => setProblem(e.message));
    return () => { gone = true; host.current?.close(); unlock(); };
  }, []);
  const h = host.current;
  if (problem || !h) return html`<${Wait} text=${problem || 'Opening your game…'} back=${!!problem} />`;
  const act = async (op, args) => h.act(op, args);
  const remove = () => tryTo(async () => { for (const s of h.state.sessions) for (const a of s.audio) await audio.remove(a.id); h.close(); await games.remove(code); go(''); });
  return html`<${Bar1} status=${h.up ? '' : 'Connecting to the players…'} /><${DM} view=${h.view()} act=${act} link=${linkTo(code)} extra=${html`<div class="buttons"><button type="button" onClick=${() => tryTo(() => backUp([h.record]))}>Back up this game</button><button type="button" onClick=${() => go('')}>Switch game</button></div><${Sure} onYes=${remove}>Delete this game</${Sure}>`} />`;
}
const Bar1 = ({ status }) => (status ? html`<p class="status" role="status">${status}</p>` : null);
const Wait = ({ text, back }) => html`<div class="wait"><p>${text}</p>${back && html`<button type="button" onClick=${() => go('')}>Back to start</button>`}</div>`;

/* ---------- a player's seat ---------- */
function Join({ code }) {
  const [, redraw] = useReducer(x => x + 1, 0), guest = useRef();
  useAwake();
  useEffect(() => {
    const seat = seats.get(code) || { code, token: randomToken() };
    const g = guest.current = new Guest(seat, s => seats.put({ ...s, at: Date.now() }), () => {
      const v = g.view; if (v && (g.seat.name !== v.name || g.seat.char !== v.chars[v.me]?.name)) { g.seat.name = v.name; g.seat.char = v.chars[v.me]?.name; seats.put({ ...g.seat, at: Date.now() }); }
      if (v?.role === 'player') sheets.put(code, v.chars[v.me]);
      redraw();
    });
    g.start().catch(e => toast(e.message, true)); return () => g.close();
  }, []);
  const g = guest.current, v = g?.view;
  if (!v) return html`<${Wait} back text=${g?.status === 'waiting' ? `Looking for game ${showCode(code)}. The DM's screen needs to be open. If it is, check the code.` : 'Connecting…'} />`;
  const status = g.status === 'live' ? '' : g.status === 'waiting' ? "Waiting for the DM's screen. Changes are paused." : 'You are offline. Reconnecting…', act = (op, args) => g.act(op, args);
  return html`<${Bar1} status=${status} />${v.role === 'lobby' ? html`<${Lobby} v=${v} act=${act} code=${code} />` : html`<${Player} view=${v} act=${act} status=${g.status} />`}`;
}
function Lobby({ v, act, code }) {
  const [make, setMake] = useState(false), old = sheets.all().filter(s => !v.chars.some(c => c.name === s.name));
  const join = args => tryTo(() => act('join', args));
  return html`<div class="home"><header><h1>${v.name}</h1><p>Who are you playing?</p></header><main>
    ${v.chars.length > 0 && html`<section><h2>Characters in this game</h2><ul class="list">${v.chars.map(c => html`<li key=${c.id}><button type="button" class="rulerow" disabled=${c.taken} onClick=${() => join({ charId: c.id })}><span class="wname">${c.name}</span><small>${c.taken ? 'Already being played' : `Level ${c.level} ${c.cls}`}</small></button></li>`)}</ul><p class="hint">Changed phones? Ask the DM to open the Party tab and move your character.</p></section>`}
    <section><h2>Someone new</h2><button type="button" class="main" onClick=${() => setMake(true)}>Make a character</button>
      ${old.length > 0 && html`<h3>Bring one from another game</h3><ul class="list">${old.map(s => html`<li key=${s.from}><button type="button" class="rulerow" onClick=${() => join({ char: s })}><span class="wname">${s.name}</span><small>Level ${s.level} ${s.cls}</small></button></li>`)}</ul>`}</section>
    <button type="button" class="quiet" onClick=${() => go('')}>Back to start</button></main>${make && html`<${NewCharacter} rules=${v.rules} close=${() => setMake(false)} onMake=${x => join({ char: x })} />`}</div>`;
}

/* ---------- sample game, all on one device ---------- */
let sample;
function Sample() {
  const [, redraw] = useReducer(x => x + 1, 0), [seat, setSeat] = useState('dm'); sample ||= sampleTable();
  const chars = Object.values(sample.chars), who = seat === 'dm' || !sample.chars[seat] ? { role: 'dm' } : { role: 'player', charId: seat };
  const act = async (op, args) => { sample = apply(sample, who, op, args); redraw(); };
  const busy = id => sample.prompts.some(p => p.charId === id && p.status === 'open') || sample.notes.some(n => n.charId === id && n.from === 'dm' && !n.read) || sample.combat.turn === id;
  return html`<nav class="samplebar" aria-label="Sample game"><button type="button" class="quiet" onClick=${() => { sample = null; go(''); }}>Leave</button>${[['dm', 'DM'], ...chars.map(c => [c.id, c.name])].map(([id, n]) => html`<button type="button" key=${id} aria-pressed=${(who.charId || 'dm') === id} onClick=${() => { setSeat(id); scrollTo(0, 0); }}>${n}${id !== 'dm' && busy(id) ? html`<i class="dot"><span class="sr">, needs attention</span></i>` : ''}</button>`)}</nav>
    <div class="sampled">${who.role === 'dm' ? html`<${DM} key="dm" view=${viewFor(sample, who, chars.map(c => c.id))} act=${act} />` : html`<${Player} key=${seat} view=${viewFor(sample, who)} act=${act} status="live" />`}</div>`;
}

render(html`<${App} />`, document.getElementById('app'));
