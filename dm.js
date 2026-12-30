// The DM's screen.
import { html, useState, useEffect, useRef, Field, Input, Select, Check, Chips, Sure, Dialog, Fold, Tabs, Bar, HpEdit, tryTo, toast, flip, signed, today, niceDate, ago, TARGETS } from './ui.js';
import { rollFor, armorClass, healthWord } from './engine.js';
import { HOUSE, MASTERIES } from './rules.js';
import { Scores, RollList, Trackers, Conditions, WeaponLines, WeaponEditor, OwnWeapon, blankWeapon, ItemForm, blankItem, CharEditor } from './sheet.js';
import { NewCharacter } from './create.js';
import { showCode, randomToken } from './codes.js';

// clips: {save(sessionId, id, sec, blob), load(id)} for voice notes
export function DM({ view: v, act, link, extra, clips }) {
  const [tab, setTab] = useState('fight'), [more, setMore] = useState(false);
  const waiting = v.prompts.filter(p => p.status === 'open').length, whispers = v.notes.filter(n => n.from === 'player' && !n.read).length;
  const wide = useWide(), at = wide && tab === 'fight' ? 'ask' : tab;
  return html`<div class="dm"><header class="top"><div><h1>${v.name}</h1><p>${link ? html`Room code <b class="code">${showCode(v.code)}</b>` : v.kind === 'oneshot' ? 'One-shot' : 'Campaign'}</p></div><button type="button" onClick=${() => setMore(true)}>Game</button></header>
    <main>${(wide || at === 'fight') && html`<div class="col"><${Fight} v=${v} act=${act} link=${link} /></div>`}
      ${(wide || at !== 'fight') && html`<div class="col">${wide && html`<${Tabs} tab=${at} set=${setTab} tabs=${TABS(waiting, whispers).slice(1)} />`}
        ${at === 'ask' && html`<${Ask} v=${v} act=${act} />`}${at === 'party' && html`<${Party} v=${v} act=${act} />`}${at === 'notes' && html`<${Sessions} v=${v} act=${act} clips=${clips} />`}${at === 'rules' && html`<${Rules} v=${v} act=${act} />`}</div>`}</main>
    ${!wide && html`<${Tabs} bottom tab=${tab} set=${setTab} tabs=${TABS(waiting, whispers)} />`}
    ${more && html`<${Dialog} title="This game" onClose=${() => setMore(false)}><${Field} label="Name" value=${v.name} onSave=${x => tryTo(() => act('table.update', { name: x }))} maxlength="60" />
      <${Select} label="Type" value=${v.kind} set=${x => tryTo(() => act('table.update', { kind: x }))} options=${[['campaign', 'Campaign'], ['oneshot', 'One-shot']]} />${link && html`<${Invite} code=${v.code} link=${link} />`}${extra}</${Dialog}>`}</div>`;
}
const TABS = (waiting, whispers) => [['fight', 'Fight'], ['ask', 'Ask', waiting || whispers], ['party', 'Party'], ['notes', 'Sessions'], ['rules', 'Rules']];
function useWide() { const q = matchMedia('(min-width: 960px)'), [w, set] = useState(q.matches); useEffect(() => { const f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []); return w; }
export function Invite({ code, link }) {
  return html`<div class="invite"><p>Players open the link, or type the room code.</p><p class="huge code">${showCode(code)}</p><button type="button" class="main" onClick=${async () => { try { await navigator.clipboard.writeText(link); toast('Invite link copied.'); } catch { toast(link); } }}>Copy invite link</button></div>`;
}

/* ---------- fight ---------- */
function Fight({ v, act, link }) {
  const { combat } = v, [add, setAdd] = useState(false), chars = Object.values(v.chars), on = combat.phase === 'on';
  const inFight = new Set(combat.entries.map(e => e.id)), rest = Object.values(v.monsters).filter(m => !inFight.has(m.id)).sort((a, b) => a.at - b.at);
  const missing = combat.entries.filter(e => e.init == null).length, now = v.chars[combat.turn] || v.monsters[combat.turn];
  return html`
    ${!chars.length && link && html`<section><h2>Bring in your party</h2><${Invite} code=${v.code} link=${link} /></section>`}
    <section class=${'turn' + (on ? ' mine' : '')}>
      ${combat.phase === 'off' && html`<h2>No fight right now</h2><button type="button" class="main" disabled=${!chars.length && !rest.length} onClick=${() => tryTo(() => act('combat.start'))}>Call for initiative</button>`}
      ${combat.phase === 'init' && html`<h2>${missing ? `Waiting for ${missing} initiative ${missing > 1 ? 'rolls' : 'roll'}` : 'Everyone is in'}</h2><p>Monsters have rolled. You can type a number for anyone.</p><div class="buttons"><button type="button" class="main" onClick=${() => tryTo(() => act('combat.begin'))}>${missing ? 'Start anyway' : 'Start round 1'}</button><${Sure} onYes=${() => tryTo(() => act('combat.end'))}>Cancel fight</${Sure}></div>`}
      ${on && html`<p>Round ${combat.round}</p><h2>${now?.name || 'Nobody'}'s turn</h2><div class="buttons"><button type="button" class="main" onClick=${() => tryTo(() => act('combat.next'))}>Next turn</button><button type="button" class="quiet" onClick=${() => tryTo(() => act('combat.prev'))}>Go back</button><${Sure} onYes=${() => tryTo(() => act('combat.end'))}>End fight</${Sure}></div>`}
    </section>
    ${combat.entries.length > 0 && html`<section><h2>Turn order</h2><ul class="list">${combat.entries.map(e => html`<li key=${e.id} class="entry" aria-current=${on && e.id === combat.turn ? 'true' : undefined}>
      <${Field} hideLabel label=${'Initiative for ' + (v.chars[e.id] || v.monsters[e.id]).name} type="number" class="init" placeholder="?" value=${e.init} onSave=${x => tryTo(() => act('combat.setInit', { id: e.id, init: x }))} />
      ${e.type === 'mon' ? html`<${Monster} m=${v.monsters[e.id]} v=${v} act=${act} />` : html`<${Hero} c=${v.chars[e.id]} v=${v} act=${act} />`}</li>`)}</ul></section>`}
    <section><h2>${combat.phase === 'off' ? 'Monsters' : 'Add to the fight'}</h2>${rest.length > 0 && html`<ul class="list">${rest.map(m => html`<li key=${m.id} class="entry"><${Monster} m=${m} v=${v} act=${act} /></li>`)}</ul>`}
      ${combat.phase !== 'off' && chars.filter(c => !inFight.has(c.id)).map(c => html`<button type="button" key=${c.id} onClick=${() => tryTo(() => act('combat.join', { charId: c.id }))}>Add ${c.name}</button>`)}
      <div class="buttons"><button type="button" onClick=${() => setAdd(true)}>Add monsters</button>${Object.values(v.monsters).some(m => m.hp <= 0) && html`<${Sure} onYes=${() => tryTo(() => act('monster.clearDead'))}>Clear the dead</${Sure}>`}</div></section>
    ${add && html`<${AddMonster} act=${act} close=${() => setAdd(false)} />`}`;
}
function Hero({ c, v, act }) {
  return html`<${Fold} title=${html`${c.name}<small>AC ${armorClass(v.rules, c)}${c.conditions.length ? ', ' + c.conditions.join(', ') : ''}</small>`} side=${html`<span class="hpside"><b>${c.hp}</b>/${c.maxHp}<${Bar} hp=${c.hp} max=${c.maxHp} /></span>`}>
    <${HpEdit} name=${c.name} onChange=${d => tryTo(() => act('hp.change', { charId: c.id, delta: d }))} /><${Conditions} list=${c.conditions} onSave=${l => tryTo(() => act('char.update', { charId: c.id, patch: { conditions: l } }))} />
    <button type="button" class="quiet" onClick=${() => tryTo(() => act('combat.leave', { id: c.id }))}>Take out of the fight</button></${Fold}>`;
}
function Monster({ m, v, act }) {
  const up = p => tryTo(() => act('monster.update', { id: m.id, ...p }));
  return html`<${Fold} title=${html`${m.name}<small>AC ${m.ac}${m.hidden ? ', hidden' : ''}${m.conditions.length ? ', ' + m.conditions.join(', ') : ''}</small>`} side=${html`<span class="hpside"><b>${m.hp}</b>/${m.maxHp}<${Bar} hp=${m.hp} max=${m.maxHp} /></span>`}>
    <${HpEdit} name=${m.name} onChange=${d => tryTo(() => act('monster.hp', { id: m.id, delta: d }))} />
    <p class="hint">${v.rules.monsterHealth === 'hidden' ? "Players can't see its health." : `Players see “${v.rules.monsterHealth === 'exact' ? `${m.hp} of ${m.maxHp} HP` : healthWord(m.hp, m.maxHp)}”.`}</p>
    <${Check} label="Hidden from players" on=${m.hidden} set=${x => up({ hidden: x })} />
    <${Conditions} list=${m.conditions} onSave=${l => up({ conditions: l })} />
    ${Object.keys(v.chars).length > 0 && html`<h3>Distance to each player (ft)</h3><div class="dists">${Object.values(v.chars).map(c => html`<${Field} key=${c.id} label=${c.name} type="number" placeholder="?" value=${m.dist[c.id]} onSave=${x => tryTo(() => act('distance.set', { charId: c.id, monId: m.id, feet: x }))} />`)}</div>`}
    <div class="row three"><${Field} label="Max HP" type="number" value=${m.maxHp} onSave=${x => up({ maxHp: x })} /><${Field} label="AC" type="number" value=${m.ac} onSave=${x => up({ ac: x })} /><${Field} label="Initiative bonus" type="number" value=${m.init} onSave=${x => up({ init: x })} /></div>
    <${Field} label="Name" value=${m.name} onSave=${x => up({ name: x })} /><${Field} label="Your notes" area value=${m.text} onSave=${x => up({ text: x })} />
    <${Sure} onYes=${() => tryTo(() => act('monster.remove', { id: m.id }))}>Remove ${m.name}</${Sure}></${Fold}>`;
}
function AddMonster({ act, close }) {
  const [x, set] = useState({ name: '', hp: 10, ac: 12, init: 0, count: 1, hidden: false }), up = k => y => set({ ...x, [k]: y });
  return html`<${Dialog} title="Add monsters" onClose=${close}><div class="row wide1"><${Input} label="Name" placeholder="Goblin" value=${x.name} set=${up('name')} maxlength="60" /><${Input} label="How many" type="number" value=${x.count} set=${up('count')} /></div>
    <div class="row three"><${Input} label="Hit points" type="number" value=${x.hp} set=${up('hp')} /><${Input} label="Armor class" type="number" value=${x.ac} set=${up('ac')} /><${Input} label="Initiative bonus" value=${x.init} set=${up('init')} /></div><${Check} label="Keep hidden from players for now" on=${x.hidden} set=${up('hidden')} />
    <div class="buttons"><button type="button" class="main" onClick=${async () => { if (await tryTo(() => act('monster.add', x))) close(); }}>Add to the table</button></div></${Dialog}>`;
}

/* ---------- ask ---------- */
function Ask({ v, act }) {
  const chars = Object.values(v.chars), [who, setWho] = useState([]), [roll, setRoll] = useState('skill|perception'), [adv, setAdv] = useState(''), [dc, setDc] = useState(''), [custom, setCustom] = useState(''), [note, setNote] = useState('');
  const picked = who.filter(id => v.chars[id]), [kind, key] = roll.split('|'), k = kind === 'custom' ? custom : key;
  const send = async () => { if (await tryTo(() => act('prompt.send', { charIds: picked, kind, key: k, adv, dc }), `Sent to ${picked.length === 1 ? v.chars[picked[0]].name : picked.length + ' players'}.`)) setDc(''); };
  const whispers = v.notes.filter(n => n.kind === 'note').slice(-20).reverse();
  const feed = [...v.prompts.map(p => ({ ...p, isRoll: true })), ...v.feed].sort((a, b) => b.at - a.at);
  if (!chars.length) return html`<section><h2>Ask for a roll</h2><p class="hint">Once players join, you can send them rolls and secret notes from here.</p></section>`;
  return html`<section><h2>Ask for a roll or send a note</h2>
      <${Chips} label="Players" options=${[['*', 'Everyone'], ...chars.map(c => [c.id, c.name])]} value=${picked.length === chars.length ? ['*', ...picked] : picked} toggle=${x => setWho(x === '*' ? (picked.length === chars.length ? [] : chars.map(c => c.id)) : flip(picked, x))} />
      <label class="field"><span>Roll</span><select value=${roll} onChange=${e => setRoll(e.target.value)}><optgroup label="Skills">${v.rules.skills.map(s => html`<option value=${'skill|' + s.id} selected=${roll === 'skill|' + s.id}>${s.name}</option>`)}</optgroup><optgroup label="Saves">${v.rules.abilities.map(a => html`<option value=${'save|' + a.id}>${a.name} save</option>`)}</optgroup><optgroup label="Ability checks">${v.rules.abilities.map(a => html`<option value=${'check|' + a.id}>${a.name} check</option>`)}</optgroup><option value="custom|">Something else</option></select></label>
      ${kind === 'custom' && html`<${Input} label="What are they rolling for?" value=${custom} set=${setCustom} maxlength="60" />`}
      ${picked.length > 0 && kind !== 'custom' && html`<p class="parts">${picked.map(id => { const r = rollFor(v.rules, v.chars[id], kind, k); return r && html`<span key=${id}>${v.chars[id].name} <b>${signed(r.total)}</b></span>`; })}</p>`}
      <div class="row"><${Select} label="Dice" value=${adv} set=${setAdv} options=${[['', 'Normal'], ['adv', 'Advantage'], ['dis', 'Disadvantage']]} /><${Input} label="DC (only you see it)" type="number" value=${dc} set=${setDc} /></div>
      <button type="button" class="main" disabled=${!picked.length || (kind === 'custom' && !custom.trim())} onClick=${send}>Ask for the roll</button>
      <${Input} label="Secret note" area value=${note} set=${setNote} maxlength="1000" /><button type="button" class="main" disabled=${!picked.length || !note.trim()} onClick=${async () => { if (await tryTo(() => act('note.send', { charIds: picked, text: note }), 'Note sent.')) setNote(''); }}>Send secret note</button></section>
    <section><h2>What came back</h2>${feed.length ? html`<ul class="feed">${feed.map(f => { const n = v.chars[f.charId]?.name || 'Someone'; return f.isRoll
      ? html`<li key=${f.id} class=${f.status}><span><b>${n}</b> ${f.label}${f.adv ? (f.adv === 'adv' ? ', advantage' : ', disadvantage') : ''}<small>${f.status === 'open' ? 'Waiting for the roll' : `${f.die} on the die${f.dc != null ? `, DC ${f.dc}` : ''}`}</small></span>${f.status === 'open' ? html`<button type="button" class="quiet" onClick=${() => tryTo(() => act('prompt.cancel', { id: f.id }))}>Cancel</button>` : html`<span class=${'result' + (f.dc != null ? (f.total >= f.dc ? ' pass' : ' miss') : '')}><b>${f.total}</b>${f.dc != null ? (f.total >= f.dc ? 'Passed' : 'Failed') : f.die === 20 ? 'Natural 20' : f.die === 1 ? 'Natural 1' : ''}</span>`}</li>`
      : html`<li key=${f.id}><span><b>${n}</b> ${f.text}<small>${f.ac != null ? `${f.die} on the die, against AC ${f.ac}` : ago(f.at)}</small></span>${f.amount != null && f.monId && v.monsters[f.monId] ? (f.done ? html`<small>Applied</small>` : html`<button type="button" class="hurt" onClick=${() => tryTo(() => act('feed.apply', { id: f.id }))}>Apply ${f.amount}</button>`) : f.hit != null ? html`<span class=${'result ' + (f.hit ? 'pass' : 'miss')}>${f.hit ? 'Hits' : 'Misses'}</span>` : null}</li>`; })}</ul><${Sure} onYes=${() => tryTo(() => act('feed.clear'))}>Clear results</${Sure}>` : html`<p class="hint">Rolls, attacks and potions show up here.</p>`}</section>
    ${whispers.length > 0 && html`<section><h2>Secret notes</h2><ul class="letters">${whispers.map(n => html`<li key=${n.id} class=${n.from === 'dm' ? 'player' : 'dm'}><small>${n.from === 'dm' ? `You to ${v.chars[n.charId]?.name}${n.read ? ', read' : ', not read yet'}` : `${v.chars[n.charId]?.name} to you`}, ${ago(n.at)}</small><p>${n.text}</p>${n.from === 'player' && !n.read && html`<button type="button" class="quiet" onClick=${() => tryTo(() => act('note.seen', { id: n.id }))}>Mark as read</button>`}</li>`)}</ul></section>`}`;
}

/* ---------- party ---------- */
function Party({ v, act }) {
  const [make, setMake] = useState(false), chars = Object.values(v.chars);
  return html`<section><h2>Party</h2>${chars.map(c => html`<${PartyMember} key=${c.id} c=${c} v=${v} act=${act} />`)}
    <div class="buttons"><button type="button" onClick=${() => setMake(true)}>Add a character</button></div><p class="hint">Players can make their own when they join, or pick one you added.</p></section>
    ${chars.length > 0 && html`<section><h2>Rest</h2><div class="buttons"><${Sure} cls="" onYes=${() => tryTo(() => act('rest', { type: 'short' }), 'Short rest taken.')}>Short rest</${Sure}><${Sure} cls="" onYes=${() => tryTo(() => act('rest', { type: 'long' }), 'Long rest taken.')}>Long rest</${Sure}></div><p class="hint">A long rest restores everyone's hit points and trackers.</p></section>`}
    ${make && html`<${NewCharacter} rules=${v.rules} close=${() => setMake(false)} onMake=${async x => { if (await tryTo(() => act('char.create', { char: x }))) setMake(false); }} />`}`;
}
function PartyMember({ c, v, act }) {
  const [give, setGive] = useState(false), [edit, setEdit] = useState(false), [wpn, setWpn] = useState(null);
  return html`<${Fold} title=${html`${c.name}<small>${[c.player, `level ${c.level} ${c.cls}`, c.rolled && 'rolled for stats', v.online.includes(c.id) ? 'connected' : 'not connected'].filter(Boolean).join(', ')}</small>`} side=${html`<span class="hpside"><b>${c.hp}</b>/${c.maxHp}<${Bar} hp=${c.hp} max=${c.maxHp} /></span>`}>
    <${HpEdit} name=${c.name} onChange=${d => tryTo(() => act('hp.change', { charId: c.id, delta: d }))} />
    <h3>Items</h3>${c.items.length ? html`<ul class="list">${c.items.map(i => html`<li key=${i.id} class="item"><span class="wname">${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}<small>${i.text}</small></span>${i.qty > 1 && html`<button type="button" class="quiet" onClick=${() => tryTo(() => act('item.take', { charId: c.id, itemId: i.id, qty: 1 }))}>Take 1</button>`}<${Sure} onYes=${() => tryTo(() => act('item.take', { charId: c.id, itemId: i.id }))}>Take${i.qty > 1 ? ' all' : ''}</${Sure}></li>`)}</ul>` : html`<p class="hint">Nothing in the bag. ${c.gold} gold.</p>`}
    <button type="button" onClick=${() => setGive(true)}>Give an item</button>
    <h3>Weapons</h3><ul class="list">${c.weapons.map(w => html`<li key=${w.id}><button type="button" class="weapon" onClick=${() => setWpn(w)}><${WeaponLines} c=${c} rules=${v.rules} w=${w} /></button></li>`)}</ul><button type="button" class="quiet" onClick=${() => setWpn(blankWeapon)}>Add a weapon</button>
    <h3>Abilities</h3><${Scores} c=${c} rules=${v.rules} /><${Fold} title="Skills and saves"><${RollList} c=${c} rules=${v.rules} kind="skill" ids=${v.rules.skills.map(s => s.id)} /><h3>Saves</h3><${RollList} c=${c} rules=${v.rules} kind="save" ids=${v.rules.abilities.map(a => a.id)} /></${Fold}>
    <${Fold} title="Trackers"><${Trackers} c=${c} act=${act} /></${Fold}>
    <div class="buttons"><button type="button" onClick=${() => setEdit(true)}>Edit character</button><${Sure} onYes=${() => tryTo(() => act('char.release', { charId: c.id }), `${c.name} can now be picked on another phone.`)}>Move to another phone</${Sure}><${Sure} onYes=${() => tryTo(() => act('char.remove', { charId: c.id }))}>Delete character</${Sure}></div>
    ${give && html`<${ItemForm} title=${'Give ' + c.name + ' an item'} verb="Give item" rules=${v.rules} item=${blankItem} close=${() => setGive(false)} onSave=${async x => { if (await tryTo(() => act('item.give', { charId: c.id, item: x }), 'Item given.')) setGive(false); }} />`}
    ${wpn && (wpn.id || wpn.byHand ? html`<${WeaponEditor} c=${c} rules=${v.rules} act=${act} w=${wpn} close=${() => setWpn(null)} />` : html`<${OwnWeapon} c=${c} rules=${v.rules} act=${act} w=${wpn} close=${() => setWpn(null)} byHand=${() => setWpn({ ...wpn, byHand: true })} />`)}
    ${edit && html`<${Dialog} title=${'Edit ' + c.name} onClose=${() => setEdit(false)}><${CharEditor} c=${c} rules=${v.rules} act=${act} /></${Dialog}>`}</${Fold}>`;
}

/* ---------- sessions ---------- */
function Sessions({ v, act, clips }) {
  const [fresh, setFresh] = useState(null), list = [...v.sessions].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.at - a.at);
  const add = async () => { const id = randomToken().slice(0, 12); setFresh(id); await tryTo(() => act('session.save', { id, date: today(), title: `Session ${v.sessions.length + 1}` })); };
  return html`<section><h2>Session history</h2><button type="button" class="main" onClick=${add}>Start a session summary</button>
    ${list.length ? list.map(s => html`<${Fold} key=${s.id} start=${s.id === fresh} title=${html`${s.title || 'Untitled session'}<small>${niceDate(s.date)}${s.shared ? ', shared with players' : ''}</small>`}>
      <div class="row wide1"><${Field} label="Title" value=${s.title} onSave=${x => tryTo(() => act('session.save', { id: s.id, title: x }))} /><${Field} label="Date" type="date" value=${s.date} onSave=${x => tryTo(() => act('session.save', { id: s.id, date: x }))} /></div>
      <${Field} label="What happened" area rows="8" value=${s.text} onSave=${x => tryTo(() => act('session.save', { id: s.id, text: x }))} placeholder="Type here, or tap the microphone on your keyboard to dictate." />
      <${Voice} s=${s} act=${act} clips=${clips} /><${Check} label="Share the written summary with players" on=${s.shared} set=${x => tryTo(() => act('session.save', { id: s.id, shared: x }))} />
      <${Sure} onYes=${() => tryTo(() => act('session.remove', { id: s.id }))}>Delete this session</${Sure}></${Fold}>`) : html`<p class="hint">Write or record what happened after each game. Every campaign keeps its own history.</p>`}</section>`;
}
function Voice({ s, act, clips }) {
  const [rec, setRec] = useState(null), [sec, setSec] = useState(0), [unsent, setUnsent] = useState(null), live = useRef();
  useEffect(() => () => live.current?.stop(), []);
  useEffect(() => { if (!rec) return; const k = setInterval(() => setSec(Math.round((Date.now() - rec) / 1000)), 500); return () => clearInterval(k); }, [rec]);
  const start = async () => {
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast("The microphone isn't available. Allow it for this site in your browser settings, then try again.", true); }
    const r = new MediaRecorder(stream, { audioBitsPerSecond: 32000 }), parts = [], t0 = Date.now();
    r.ondataavailable = e => parts.push(e.data);
    r.onstop = async () => {
      clearTimeout(limit); stream.getTracks().forEach(t => t.stop()); live.current = null; setRec(null);
      const id = randomToken().slice(0, 12), mime = r.mimeType || 'audio/mp4';
      const sec = Math.round((Date.now() - t0) / 1000), blob = new Blob(parts, { type: mime });
      const send = () => tryTo(() => clips.save(s.id, id, sec, blob), 'Voice note saved.');
      if (!(await send())) setUnsent(() => async () => { if (await send()) setUnsent(null); });
    };
    const limit = setTimeout(() => r.state !== 'inactive' && r.stop(), 20 * 60000);
    live.current = { stop: () => r.state !== 'inactive' && r.stop() }; r.start(1000); setSec(0); setRec(Date.now());
  };
  const clock = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  return html`<h3>Voice notes</h3>${s.audio.map(a => html`<${Clip} key=${a.id} a=${a} clips=${clips} label=${clock(a.sec)} drop=${() => tryTo(() => act('session.dropAudio', { id: s.id, audioId: a.id }))} />`)}
    ${unsent && html`<p>Your last recording isn't saved yet. Keep this page open.</p><button type="button" class="main" onClick=${unsent}>Try saving again</button>`}
    ${rec ? html`<button type="button" class="danger" onClick=${() => live.current?.stop()}>Stop recording, ${clock(sec)}</button>` : html`<button type="button" onClick=${start}>Record a voice note</button>`}`;
}
function Clip({ a, clips, label, drop }) {
  const [url, set] = useState(null);
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  return html`<div class="clip">${url ? html`<audio controls src=${url} aria-label=${'Voice note, ' + label}></audio>` : html`<button type="button" onClick=${() => tryTo(async () => set(URL.createObjectURL(await clips.load(a.id))))}>Play voice note, ${label}</button>`}<${Sure} onYes=${drop}>Delete</${Sure}></div>`;
}

/* ---------- rules ---------- */
function Rules({ v, act }) {
  const r = v.rules, [edit, set] = useState(null), open = (list, x) => set({ list, x });
  const rows = (list, side) => html`<ul class="list">${(r[list] || []).map(x => html`<li key=${x.id}><button type="button" class="rulerow" onClick=${() => open(list, x)}><span class="wname">${x.name || x.title || x.label}</span><small>${side(x)}</small></button></li>`)}</ul>`;
  const ab = id => r.abilities.find(a => a.id === id)?.name || 'Ability', target = t => TARGETS(r).find(x => x[0] === t)?.[1] || t;
  return html`<section><h2>Always on</h2>${HOUSE.map(h => html`<div class="rule" key=${h.id}><h3>${h.title}</h3><p>${h.text}</p></div>`)}</section>
    <section><h2>House rules for this game</h2><p class="hint">Changes here only affect ${v.name}. Players see these on their Notes tab.</p>${rows('texts', () => '')}<button type="button" onClick=${() => open('texts', { title: '', text: '' })}>Write a rule</button></section>
    <section><h2>Bonuses for the whole party</h2><p class="hint">Added to everyone's numbers automatically.</p>${rows('mods', x => `${signed(x.value)} to ${target(x.target).toLowerCase()}`)}<button type="button" onClick=${() => open('mods', { label: '', target: 'all', value: 1 })}>Add a bonus or penalty</button></section>
    <section><h2>What players get each turn</h2>${rows('actions', x => `${x.max} per turn`)}<button type="button" onClick=${() => open('actions', { name: '', max: 1 })}>Add an action type</button></section>
    <section><${Fold} title="Skills">${rows('skills', x => ab(x.ability))}<button type="button" onClick=${() => open('skills', { name: '', ability: 'wis' })}>Add a skill</button></${Fold}>
      <${Fold} title="Abilities">${rows('abilities', () => '')}<button type="button" onClick=${() => open('abilities', { name: '' })}>Add an ability</button></${Fold}>
      <${Fold} title="Custom weapons">${rows('weapons', x => `${x.damage} ${x.type}`)}<button type="button" onClick=${() => open('weapons', { ...blankWeapon })}>Add a weapon to the list</button></${Fold}>
      <${Fold} title="Custom armor">${rows('armors', x => `AC ${x.base}${x.dex === 'none' ? '' : x.dex === 'two' ? ' + Dex, up to 2' : ' + Dex'}${x.plus ? ' + ' + ab(x.plus) : ''}`)}<button type="button" onClick=${() => open('armors', { name: '', base: 12, dex: 'all', plus: '' })}>Add armor to the list</button></${Fold}>
      <${Fold} title="Custom masteries">${rows('masteries', () => '')}<button type="button" onClick=${() => open('masteries', { name: '', text: '' })}>Add a mastery</button></${Fold}></section>
    <section><h2>Options</h2><${Select} label="Players see monster health as" value=${r.monsterHealth} set=${x => tryTo(() => act('rules.option', { key: 'monsterHealth', value: x }))} options=${[['words', 'Words, such as Hurt or Bloodied'], ['exact', 'Exact hit points'], ['hidden', 'Nothing until it drops']]} /><${Select} label="Proficiency bonus" value=${r.prof} set=${x => tryTo(() => act('rules.option', { key: 'prof', value: x }))} options=${[['standard', 'Grows with level, from +2'], ['none', 'Not used']]} /><${Select} label="Skills a new character gets from a background" value=${r.backgroundSkills || '2'} set=${x => tryTo(() => act('rules.option', { key: 'backgroundSkills', value: x }))} options=${['0', '1', '2', '3', '4', '5', '6'].map(n => [n, n])} /></section>
    ${edit && html`<${RuleEditor} ...${edit} rules=${r} act=${act} close=${() => set(null)} />`}`;
}
function RuleEditor({ list, x: start, rules, act, close }) {
  const [x, set] = useState(start), up = k => y => set(z => ({ ...z, [k]: y })), name = list === 'texts' ? 'title' : list === 'mods' ? 'label' : 'name';
  const titles = { texts: 'House rule', mods: 'Bonus or penalty', actions: 'Action type', skills: 'Skill', abilities: 'Ability', weapons: 'Custom weapon', armors: 'Custom armor', masteries: 'Custom mastery' };
  return html`<${Dialog} title=${titles[list]} onClose=${close}><${Input} label=${list === 'texts' ? 'Title' : 'Name'} value=${x[name]} set=${up(name)} maxlength="80" />
    ${(list === 'texts' || list === 'masteries') && html`<${Input} label="What it does" area value=${x.text} set=${up('text')} />`}
    ${list === 'mods' && html`<div class="row"><${Select} label="Applies to" value=${x.target} set=${up('target')} options=${TARGETS(rules)} /><${Input} label="Amount" placeholder="1 or -1" value=${x.value} set=${up('value')} /></div>`}
    ${list === 'actions' && html`<${Input} label="How many each turn" type="number" value=${x.max} set=${up('max')} />`}
    ${list === 'skills' && html`<${Select} label="Uses" value=${x.ability} set=${up('ability')} options=${rules.abilities.map(a => [a.id, a.name])} />`}
    ${list === 'armors' && html`<div class="row"><${Input} label="Base armor class" type="number" value=${x.base} set=${up('base')} /><${Select} label="Adds Dexterity" value=${x.dex} set=${up('dex')} options=${[['all', 'All of it'], ['two', 'Up to +2'], ['none', 'No']]} /></div><${Select} label="Also adds" value=${x.plus} set=${up('plus')} options=${[['', 'Nothing else'], ...rules.abilities.map(a => [a.id, a.name])]} />`}
    ${list === 'weapons' && html`<div class="row"><${Input} label="Damage" value=${x.damage} set=${up('damage')} /><${Input} label="Type" value=${x.type} set=${up('type')} /></div><div class="row"><${Select} label="Uses" value=${x.ability} set=${up('ability')} options=${[['finesse', 'Best of Str or Dex'], ...rules.abilities.map(a => [a.id, a.name])]} /><${Select} label="Mastery" value=${x.mastery} set=${up('mastery')} options=${[['', 'None'], ...rules.masteries.map(m => [m.id, m.name]), ...MASTERIES.map(m => [m.id, m.name])]} /></div><${Input} label="Properties" value=${x.props} set=${up('props')} /><${Input} label="Range" value=${x.range} set=${up('range')} />`}
    <div class="buttons"><button type="button" class="main" onClick=${async () => { if (await tryTo(() => act('rules.set', { list, entry: x }))) close(); }}>Save</button>${start.id && html`<${Sure} onYes=${async () => { if (await tryTo(() => act('rules.remove', { list, id: start.id }))) close(); }}>Remove</${Sure}>`}</div></${Dialog}>`;
}
