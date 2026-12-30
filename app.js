// Start screen, and the frame around a game: run one, join one, or try the sample.
import { html, render, useState, useEffect, useRef, useReducer, Input, Select, Sure, Dialog, Toasts, toast, tryTo, useAwake } from './ui.js';
import { apply, viewFor } from './engine.js';
import { cleanCode, showCode, randomToken } from './codes.js';
import { oldGames, seats, sheets } from './store.js';
import { Link, call, dm } from './link.js';
import { DM } from './dm.js';
import { Player } from './player.js';
import { NewCharacter } from './create.js';
import { sampleTable } from './sample.js';

const linkTo = code => location.origin + location.pathname + '#' + code;
const go = hash => { location.hash = hash; };

function App() {
  const [hash, set] = useState(location.hash.slice(1));
  useEffect(() => { const f = () => { set(location.hash.slice(1)); scrollTo(0, 0); }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const code = cleanCode(hash);
  return html`${hash === 'sample' ? html`<${Sample} />` : hash.startsWith('dm-') ? html`<${Run} key=${hash} code=${cleanCode(hash.slice(3))} />` : code.length === 8 ? html`<${Join} key=${code} code=${code} />` : html`<${Home} />`}<${Toasts} />`;
}

/* ---------- start screen ---------- */
function Home() {
  const [taken, setTaken] = useState(seats.all()), [code, setCode] = useState('');
  return html`<div class="home"><header><h1>Party screens for your game</h1><p>The DM runs the table. Everyone else follows along on their phone.</p></header><main>
    <section><h2>Join a game</h2><form onSubmit=${e => { e.preventDefault(); const c = cleanCode(code); c.length === 8 ? go(c) : toast('A room code has 8 letters and numbers.', true); }}><input class="die code" aria-label="Room code" placeholder="Room code" autocapitalize="characters" autocomplete="off" value=${code} onInput=${e => setCode(e.target.value.toUpperCase())} /><button class="main">Join</button></form>
      ${taken.length > 0 && html`<ul class="list">${taken.map(s => html`<li key=${s.code} class="item"><button type="button" class="name" onClick=${() => go(s.code)}><span>${s.name || showCode(s.code)}</span><small>${s.char ? 'Playing ' + s.char : 'Player'}</small></button><${Sure} onYes=${() => { seats.remove(s.code); setTaken(seats.all()); }}>Forget</${Sure}></li>`)}</ul>`}</section>
    <section><h2>Run a game</h2><${Games} /></section>
    <section><h2>Just looking?</h2><p>Play with a made-up party on this one device. You can switch between the DM and each player.</p><button type="button" onClick=${() => go('sample')}>Try the sample game</button></section>
  </main></div>`;
}
function Games() {
  const [mine, setMine] = useState(null), [problem, setProblem] = useState(''), [signedIn, setSignedIn] = useState(!!dm.token), [make, setMake] = useState(false), [old, setOld] = useState([]), [busy, setBusy] = useState(false), file = useRef();
  const load = async () => {
    setProblem(''); oldGames.all().then(setOld).catch(() => {});
    if (dm.token) try { setMine((await call('GET', 'games')).games); } catch (e) { setProblem(e.message); }
    setSignedIn(!!dm.token);
  };
  useEffect(() => { load(); }, [signedIn]);
  const move = async () => { setBusy(true); let n = 0; await tryTo(async () => { for (const g of old) { await upload(g, id => oldGames.clip(id).then(x => x && new Blob([x.bytes], { type: x.mime }))); await oldGames.moved(g); n++; } }); setBusy(false); await load(); if (n) toast(`Moved ${n} ${n > 1 ? 'games' : 'game'} online.`); };
  const restore = async f => { if (!f) return; setBusy(true); await tryTo(async () => { const n = await restoreBackup(f); toast(`Restored ${n} ${n > 1 ? 'games' : 'game'}.`); }); setBusy(false); load(); };
  const found = old.length > 0 && html`<p>${old.length > 1 ? `${old.length} games are` : `${old[0].state.name} is`} saved only on this device.</p>`;
  if (!signedIn) return html`${found}<${SignIn} done=${() => setSignedIn(true)} />`;
  return html`${problem && html`<p>${problem}</p><button type="button" onClick=${load}>Try again</button>`}${!mine && !problem && html`<p class="hint">Loading your games…</p>`}
    ${found && html`<div class="news">${found}<button type="button" class="main" disabled=${busy} onClick=${move}>${busy ? 'Moving…' : 'Move online'}</button></div>`}
    ${mine?.length > 0 && html`<ul class="list">${mine.map(g => html`<li key=${g.code} class="item"><button type="button" class="name" onClick=${() => go('dm-' + g.code)}><span>${g.name}</span><small>${g.kind === 'oneshot' ? 'One-shot' : 'Campaign'}, ${g.characters} ${g.characters === 1 ? 'character' : 'characters'}, ${g.sessions} ${g.sessions === 1 ? 'session' : 'sessions'}</small></button></li>`)}</ul>`}
    ${mine && html`<div class="buttons"><button type="button" class="main" onClick=${() => setMake(true)}>New campaign or one-shot</button></div>
      <div class="buttons">${mine.length > 0 && html`<button type="button" class="quiet" disabled=${busy} onClick=${async () => { setBusy(true); await tryTo(() => backUp(mine.map(g => g.code))); setBusy(false); }}>Download a backup</button>`}<button type="button" class="quiet" disabled=${busy} onClick=${() => file.current.click()}>Restore a backup</button><${Sure} onYes=${async () => { await call('POST', 'logout').catch(() => {}); dm.token = null; setMine(null); setSignedIn(false); }}>Sign out</${Sure}><input ref=${file} type="file" accept=".json,application/json" hidden onChange=${e => { restore(e.target.files[0]); e.target.value = ''; }} /></div>
      <p class="hint">Games save online as you play. Sign in with your DM password to open them on any device.</p>`}
    ${make && html`<${NewGame} mine=${mine} close=${() => setMake(false)} />`}`;
}
function SignIn({ done }) {
  const [claimed, setClaimed] = useState(null), [pw, setPw] = useState(''), [problem, setProblem] = useState('');
  const look = () => { setProblem(''); call('GET', 'status').then(r => setClaimed(r.claimed), e => setProblem(e.message)); };
  useEffect(look, []);
  if (problem) return html`<p>${problem}</p><button type="button" onClick=${look}>Try again</button>`;
  if (claimed === null) return html`<p class="hint">Connecting…</p>`;
  return html`<p>${claimed ? 'Enter the DM password to see your games.' : 'Choose a DM password. It opens your games on any device, so keep it somewhere safe.'}</p>
    <form onSubmit=${async e => { e.preventDefault(); if (await tryTo(async () => { dm.token = (await call('POST', claimed ? 'login' : 'claim', { password: pw })).token; })) done(); else look(); }}><input type="password" aria-label="DM password" placeholder=${claimed ? 'DM password' : 'At least 10 characters'} autocomplete=${claimed ? 'current-password' : 'new-password'} value=${pw} onInput=${e => setPw(e.target.value)} /><button class="main" disabled=${!pw}>${claimed ? 'Sign in' : 'Set password'}</button></form>`;
}
function NewGame({ mine, close }) {
  const [name, setName] = useState(''), [kind, setKind] = useState('campaign'), [from, setFrom] = useState(''), [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); await tryTo(async () => { if (!name.trim()) throw new Error('Give the game a name.'); go('dm-' + (await call('POST', 'games', { name, kind, rulesFrom: from })).code); }); setBusy(false); };
  return html`<${Dialog} title="New game" onClose=${close}><${Input} label="Name" value=${name} set=${setName} maxlength="60" /><${Select} label="Type" value=${kind} set=${setKind} options=${[['campaign', 'Campaign'], ['oneshot', 'One-shot']]} />
    <${Select} label="Rules to start from" value=${from} set=${setFrom} options=${[['', 'Standard 5e (2014)'], ...mine.map(g => [g.code, 'Copy from ' + g.name])]} /><p class="hint">Weapon mastery and your potion rules are always on. You can change everything else on the Rules tab, and other games won't be affected.</p><div class="buttons"><button type="button" class="main" disabled=${busy} onClick=${make}>Create game</button></div></${Dialog}>`;
}

/* ---------- backups ---------- */
// Puts a saved game online, then its voice notes. clip(id) gives a recording, or nothing if it is lost.
async function upload(g, clip, copy) {
  const { code } = await call('POST', 'games', { record: { state: g.state, claims: g.claims }, copy });
  for (const s of g.state.sessions) for (const a of s.audio) { const b = await clip(a.id); if (b) await call('PUT', `games/${code}/audio/${a.id}?session=${s.id}&sec=${a.sec}`, b); }
}
async function backUp(codes) {
  const out = [];
  for (const code of codes) {
    const { record } = await call('GET', `games/${code}/export`), clips = {};
    for (const s of record.state.sessions) for (const a of s.audio) { const b = await call('GET', `games/${code}/audio/${a.id}`).catch(() => null); if (b) clips[a.id] = { mime: b.type, data: await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }) }; }
    out.push({ ...record, clips });
  }
  const d = new Date(), name = `dnd-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'dnd-game-helper', v: 1, games: out })], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Backup downloaded.');
}
async function restoreBackup(f) {
  let x; try { x = JSON.parse(await f.text()); } catch {}
  if (x?.app !== 'dnd-game-helper' || !Array.isArray(x.games)) throw new Error("That file isn't a backup from this app.");
  const have = new Set((await call('GET', 'games')).games.map(g => g.code)); let n = 0;
  // A game that is still online stays as it is, and the backup comes in beside it.
  for (const g of x.games) if (cleanCode(g?.state?.code).length === 8) { await upload(g, async id => { const c = g.clips?.[id]; return c && new Blob([Uint8Array.from(atob(c.data), b => b.charCodeAt(0))], { type: c.mime }); }, have.has(g.state.code)); n++; }
  return n;
}

/* ---------- a live game ---------- */
function useLink(make) {
  const [, redraw] = useReducer(x => x + 1, 0), ref = useRef(); useAwake();
  useEffect(() => { const l = ref.current = make(redraw); l.start(); redraw(); return () => l.close(); }, []);
  return ref.current;
}
const OFFLINE = "You're offline. Reconnecting…";
function Run({ code }) {
  const l = useLink(redraw => new Link({ code, role: 'dm', token: dm.token || '' }, redraw));
  if (l?.status === 'gone') return html`<${Wait} back text="That game isn't online. If it's still saved on the device you ran it from, sign in there and choose Move online." />`;
  if (l?.status === 'signIn') return html`<div class="home"><main><section><h2>Sign in to run this game</h2><${SignIn} done=${() => location.reload()} /></section><button type="button" class="quiet" onClick=${() => go('')}>Back to start</button></main></div>`;
  if (!l?.view) return html`<${Wait} back text="Opening your game…" />`;
  const clips = { save: (session, id, sec, blob) => call('PUT', `games/${code}/audio/${id}?session=${session}&sec=${sec}`, blob), load: id => call('GET', `games/${code}/audio/${id}`) };
  return html`<${Bar1} status=${l.status === 'live' ? '' : OFFLINE} /><${DM} view=${l.view} act=${(op, args) => l.act(op, args)} link=${linkTo(code)} clips=${clips} extra=${html`<div class="buttons"><button type="button" onClick=${() => tryTo(() => backUp([code]))}>Download a backup</button><button type="button" onClick=${() => go('')}>Switch game</button></div><${Sure} onYes=${() => tryTo(async () => { await call('DELETE', 'games/' + code); go(''); })}>Delete this game for good</${Sure}>`} />`;
}
const Bar1 = ({ status }) => (status ? html`<p class="status" role="status">${status}</p>` : null);
const Wait = ({ text, back }) => html`<div class="wait"><p>${text}</p>${back && html`<button type="button" onClick=${() => go('')}>Back to start</button>`}</div>`;

/* ---------- a player's seat ---------- */
function Join({ code }) {
  const l = useLink(redraw => {
    const seat = seats.get(code) || { code, token: randomToken() };
    const link = new Link({ code, role: 'player', token: seat.token }, () => {
      const v = link.view, char = v?.role === 'player' ? v.chars[v.me].name : undefined;
      if (v && (seat.name !== v.name || seat.char !== char)) { Object.assign(seat, { name: v.name, char, at: Date.now() }); seats.put(seat); }
      if (char) sheets.put(code, v.chars[v.me]);
      redraw();
    }); return link;
  });
  if (l?.status === 'gone') return html`<${Wait} back text=${`There's no game with the code ${showCode(code)}. Check it with your DM.`} />`;
  const v = l?.view; if (!v) return html`<${Wait} back text="Connecting…" />`;
  const act = (op, args) => l.act(op, args);
  return html`<${Bar1} status=${l.status === 'live' ? '' : OFFLINE} />${v.role === 'lobby' ? html`<${Lobby} v=${v} act=${act} code=${code} />` : html`<${Player} view=${v} act=${act} status=${l.status} />`}`;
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
let sample; const kept = new Map();
function Sample() {
  const [, redraw] = useReducer(x => x + 1, 0), [seat, setSeat] = useState('dm'); sample ||= sampleTable();
  const chars = Object.values(sample.chars), who = seat === 'dm' || !sample.chars[seat] ? { role: 'dm' } : { role: 'player', charId: seat };
  const act = async (op, args) => { sample = apply(sample, who, op, args); redraw(); };
  const busy = id => sample.prompts.some(p => p.charId === id && p.status === 'open') || sample.notes.some(n => n.charId === id && n.from === 'dm' && !n.read) || sample.combat.turn === id;
  return html`<nav class="samplebar" aria-label="Sample game"><button type="button" class="quiet" onClick=${() => { sample = null; go(''); }}>Leave</button>${[['dm', 'DM'], ...chars.map(c => [c.id, c.name])].map(([id, n]) => html`<button type="button" key=${id} aria-pressed=${(who.charId || 'dm') === id} onClick=${() => { setSeat(id); scrollTo(0, 0); }}>${n}${id !== 'dm' && busy(id) ? html`<i class="dot"><span class="sr">, needs attention</span></i>` : ''}</button>`)}</nav>
    <div class="sampled">${who.role === 'dm' ? html`<${DM} key="dm" view=${viewFor(sample, who, chars.map(c => c.id))} act=${act} clips=${{ save: (session, id, sec, blob) => { kept.set(id, blob); return act('session.addAudio', { id: session, audio: { id, sec } }); }, load: async id => kept.get(id) }} />` : html`<${Player} key=${seat} view=${viewFor(sample, who)} act=${act} status="live" />`}</div>`;
}

render(html`<${App} />`, document.getElementById('app'));
