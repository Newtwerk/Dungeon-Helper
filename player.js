// What a player sees on their phone.
import { html, useState, useEffect, useRef, Field, Input, Select, Dialog, Tabs, D20, Bar, Parts, HpEdit, Fold, tryTo, chime, signed, niceDate, ago } from './ui.js';
import { rollFor, armorClass, damageFor, masteryFor } from './engine.js';
import { HOUSE, POTION_COST } from './rules.js';
import { trainingOf } from './classes.js';
import { optionsFor, feetLeft } from './options.js';
import { reachOf } from './skins.js';
import { ArmorPicker, Scores, RollList, Trackers, Conditions, WeaponLines, OwnWeapon, blankWeapon, ItemForm, blankItem, CharEditor } from './sheet.js';

export function Player({ view: v, act, status }) {
  const [tab, setTab] = useState('fight'), c = v.chars[v.me];
  const mine = v.combat.phase === 'on' && v.combat.turn === v.me, turnKey = mine ? v.combat.round + ':' + v.me : '';
  const [seenTurn, setSeen] = useState(''), open = v.prompts.filter(p => p.status === 'open'), [hold, setHold] = useState(null);
  const unread = v.notes.filter(n => n.from === 'dm' && !n.read);
  useEffect(() => { if (turnKey) chime(); }, [turnKey]);
  const askId = open[0]?.id; useEffect(() => { if (askId) chime(); }, [askId]);
  const secret = unread.find(n => n.kind === 'note');
  const prompt = hold || open[0];
  return html`<div class="player">
    <${Head} c=${c} v=${v} act=${act} />
    <main>
      ${tab === 'fight' && html`<${Fight} v=${v} c=${c} act=${act} />`}
      ${tab === 'sheet' && html`<${Sheet} v=${v} c=${c} act=${act} />`}
      ${tab === 'bag' && html`<${Bag} v=${v} c=${c} act=${act} />`}
      ${tab === 'notes' && html`<${Notes} v=${v} act=${act} />`}
    </main>
    <${Tabs} bottom tab=${tab} set=${setTab} tabs=${[['fight', 'Fight'], ['sheet', 'Sheet'], ['bag', 'Bag', unread.some(n => n.kind === 'item')], ['notes', 'Notes']]} />
    ${status === 'live' && (prompt ? html`<${Ask} key=${prompt.id} p=${prompt} v=${v} c=${c} act=${act} hold=${setHold} />`
      : mine && seenTurn !== turnKey ? html`<${YourTurn} v=${v} go=${() => { setSeen(turnKey); setTab('fight'); }} />`
      : secret ? html`<${Dialog} title="A secret note from the DM" cls="secret" key=${secret.id}><p class="letter">${secret.text}</p><div class="buttons"><button type="button" class="main" onClick=${() => tryTo(() => act('note.read', { ids: [secret.id] }))}>I've read it</button></div></${Dialog}>` : null)}
  </div>`;
}
function Head({ c, v, act }) {
  const [on, set] = useState(false), [armor, setArmor] = useState(false);
  return html`<header class="top"><div><h1>${c.name}</h1><p>${[`Level ${c.level} ${c.cls}`.trim(), v.name].join(', ')}</p></div>
    <button type="button" class="hp" onClick=${() => set(true)} aria-label=${`Hit points ${c.hp} of ${c.maxHp}. Change`}><b>${c.hp}</b><span>of ${c.maxHp} HP${c.temp ? ` +${c.temp}` : ''}</span><${Bar} hp=${c.hp} max=${c.maxHp} /></button>
    <button type="button" class="ac" onClick=${() => setArmor(true)} aria-label=${`Armor class ${armorClass(v.rules, c)}. Change`}><b>${armorClass(v.rules, c)}</b><span>AC</span></button>
  </header>
    ${armor && html`<${Dialog} title="Armor class" onClose=${() => setArmor(false)}><${ArmorPicker} c=${c} rules=${v.rules} onSave=${patch => tryTo(() => act('char.update', { patch }))} /></${Dialog}>`}
    ${on && html`<${Dialog} title="Hit points" onClose=${() => set(false)}><p class="huge">${c.hp} <small>of ${c.maxHp}</small></p><${HpEdit} name=${c.name} onChange=${d => tryTo(() => act('hp.change', { delta: d }))} /><${Field} label="Temporary hit points" type="number" value=${c.temp} onSave=${x => tryTo(() => act('char.update', { patch: { temp: x } }))} /><h3>Conditions</h3><${Conditions} list=${c.conditions} onSave=${l => tryTo(() => act('char.update', { patch: { conditions: l } }))} /></${Dialog}>`}
`;
}
const YourTurn = ({ v, go }) => html`<${Dialog} title="Your turn!" cls="yourturn"><p>Round ${v.combat.round}</p><button type="button" class="main" onClick=${go}>Start my turn</button></${Dialog}>`;

function Ask({ p, v, c, act, hold }) {
  const [die, set] = useState(''), n = parseInt(die, 10), ok = n >= 1 && n <= 20, r = rollFor(v.rules, c, p.kind, p.key) || { label: p.label, total: 0, parts: [] };
  const [sent, setSent] = useState(null);
  const send = async () => { hold(p); if (await tryTo(() => act('prompt.answer', { id: p.id, die: n }))) { setSent(n + r.total); setTimeout(() => hold(null), 2200); } else hold(null); };
  if (sent !== null) return html`<${Dialog} title=${r.label} cls="ask" onClose=${() => hold(null)}><${D20}><b>${sent}</b></${D20}><p class="lead">Sent to the DM.</p></${Dialog}>`;
  return html`<${Dialog} title=${r.label} cls="ask">
    <${D20}><b>${ok ? n + r.total : signed(r.total)}</b></${D20}>
    <p class="lead">${ok ? `${n} on the die, ${signed(r.total)} from you.` : r.total ? `Roll a d20 and add ${signed(r.total)}.` : 'Roll a d20. You have nothing to add.'}</p>
    ${p.adv && html`<p class="lead"><b>${p.adv === 'adv' ? 'Advantage: roll two dice and use the higher.' : 'Disadvantage: roll two dice and use the lower.'}</b></p>`}
    <${Parts} roll=${r} />
    <form onSubmit=${e => { e.preventDefault(); if (ok) send(); }}><input class="die" aria-label="Number on your d20" placeholder="Number on the die" inputmode="numeric" value=${die} onInput=${e => set(e.target.value.replace(/\D/g, '').slice(0, 2))} /><button class="main" disabled=${!ok}>Send to the DM</button></form></${Dialog}>`;
}

/* ---------- fight ---------- */
function turnsAway(v) {
  const e = v.combat.entries, now = e.findIndex(x => x.id === v.combat.turn), me = e.findIndex(x => x.id === v.me);
  return now < 0 || me < 0 ? null : (me - now + e.length) % e.length;
}
function Fight({ v, c, act }) {
  const { combat } = v, away = turnsAway(v), who = combat.turn === 'hidden' ? 'Something unseen' : v.chars[combat.turn]?.name || v.monsters[combat.turn]?.name || 'Someone';
  const [atk, setAtk] = useState(null), [edit, setEdit] = useState(null), monsters = Object.values(v.monsters).sort((a, b) => a.at - b.at);
  return html`
    ${combat.phase === 'on' && html`<section class=${'turn' + (away === 0 ? ' mine' : '')}>${away === 0 ? html`<h2>Your turn!</h2><button type="button" class="main" onClick=${() => tryTo(() => act('turn.end'))}>End my turn</button>` : html`<h2>${who}'s turn</h2><p>${away === 1 ? "You're next." : away ? `${away} turns until yours.` : 'Watch for your turn.'}</p>`}</section>`}
    ${combat.phase === 'init' && html`<section class="turn"><h2>A fight is starting</h2><p>${combat.entries.find(e => e.id === v.me)?.init != null ? 'Your initiative is in. Waiting for the others.' : 'Roll initiative.'}</p></section>`}
    ${combat.phase !== 'off' && html`<section><h2>This turn</h2><div class="actions">${v.rules.actions.map(a => { const used = c.used[a.id] || 0; return html`<button type="button" key=${a.id} aria-pressed=${used >= a.max} onClick=${() => tryTo(() => act('action.set', { id: a.id, used: used >= a.max ? 0 : used + 1 }))}><b>${a.name}</b><span>${used >= a.max ? 'Used' : a.max > 1 ? `${a.max - used} left` : a.id === 'move' ? `${feetLeft(c)} ft` : 'Ready'}</span></button>`; })}</div></section>`}
    ${monsters.length > 0 && html`<section><h2>Monsters</h2><ul class="list">${monsters.map(m => html`<li key=${m.id} class=${'mon' + (m.down ? ' down' : '')}><span class="wname">${m.name}<small>${[m.health, ...m.conditions].filter(Boolean).join(', ')}</small></span>${!m.down && html`<label class="feet"><${Field} hideLabel label=${'Distance to ' + m.name + ' in feet'} type="number" placeholder="?" value=${m.feet} onSave=${x => tryTo(() => act('distance.set', { monId: m.id, feet: x }))} /><span>ft away</span></label>`}</li>`)}</ul></section>`}
    <section><h2>Weapons</h2>${c.weapons.length ? html`<ul class="list">${c.weapons.map(w => html`<li key=${w.id}><button type="button" class="weapon" onClick=${() => setAtk(w.id)}><${WeaponLines} c=${c} rules=${v.rules} w=${w} /></button></li>`)}</ul>` : html`<p class="hint">Add your weapons to see what to add to each attack.</p>`}<button type="button" class="quiet" onClick=${() => setEdit(blankWeapon)}>Add a weapon</button></section>
    <${Options} v=${v} c=${c} act=${act} />
    ${combat.phase !== 'off' && html`<section><h2>Turn order</h2><ol class="order">${combat.entries.map(e => html`<li key=${e.id} aria-current=${e.id === combat.turn ? 'true' : undefined} class=${v.monsters[e.id]?.down ? 'down' : ''}><span>${(v.chars[e.id] || v.monsters[e.id])?.name}${e.id === v.me ? ' (you)' : ''}</span><b>${e.type === 'char' ? e.init ?? '…' : ''}</b></li>`)}</ol></section>`}
    ${atk && c.weapons.some(w => w.id === atk) && html`<${Attack} v=${v} c=${c} act=${act} w=${c.weapons.find(w => w.id === atk)} close=${() => setAtk(null)} edit=${w => { setAtk(null); setEdit(w); }} />`}
    ${edit && html`<${OwnWeapon} c=${c} rules=${v.rules} act=${act} w=${edit} close=${() => setEdit(null)} />`}`;
}
// Everything the character can do, grouped by what it costs. Their own features come first.
function Options({ v, c, act }) {
  const [edit, set] = useState(null), all = optionsFor(v.rules, c), fighting = v.combat.phase === 'on', go = (op, a) => tryTo(() => act(op, a));
  const uses = name => c.resources.find(r => r.name.toLowerCase() === name.toLowerCase());
  const row = (o, cost) => { const r = uses(o.name); return html`<li key=${o.id || o.name}><p><b>${o.name}</b>${r && html`<small>${r.max - r.used} of ${r.max} left</small>`}</p><p>${o.text}</p>${o.dash && fighting && html`<button type="button" disabled=${(c.used[cost] || 0) >= (v.rules.actions.find(a => a.id === cost)?.max || 1)} onClick=${() => go('move.dash', { cost })}>Dash, +${c.speed} ft</button>`}${o.id && html`<button type="button" class="quiet" onClick=${() => set(o)}>Edit</button>`}</li>`; };
  return html`<section class="options"><h2>What you can do</h2>
    ${v.rules.actions.map(a => { const used = c.used[a.id] || 0, spent = fighting && used >= a.max, list = all[a.id], mine = list.filter(o => o.own), rest = list.filter(o => !o.own); return html`<div key=${a.id} class=${'group' + (spent ? ' spent' : '')}>
      <h3>${a.name}<small>${a.id === 'move' ? (spent ? 'Used' : `${feetLeft(c)} of ${c.speed * (1 + (c.used.dash || 0))} ft left`) : !fighting ? '' : spent ? 'Used' : a.max > 1 ? `${a.max - used} left` : 'Ready'}</small></h3>
      ${a.id === 'move' && fighting && html`<div class="buttons"><button type="button" disabled=${spent || !feetLeft(c)} onClick=${() => go('move.spend', { feet: 5 })}>Move 5 ft</button><button type="button" disabled=${spent || !c.used.feet} onClick=${() => go('move.spend', { feet: -5 })}>Take back 5 ft</button></div>`}
      ${list.length ? html`<ul>${mine.map(o => row(o, a.id))}${rest.map(o => row(o, a.id))}</ul>` : html`<p class="hint">Nothing here yet.</p>`}</div>`; })}
    <p class="hint">Features from your race, subclass and feats aren't filled in. Add them here and they'll show with the rest.</p>
    <button type="button" class="quiet" onClick=${() => set({ name: '', cost: 'action', text: '' })}>Add an option</button>
    ${edit && html`<${EditOption} o=${edit} rules=${v.rules} act=${act} close=${() => set(null)} />`}</section>`;
}
function EditOption({ o, rules, act, close }) {
  const [x, set] = useState(o), up = k => v => set({ ...x, [k]: v });
  return html`<${Dialog} title=${o.id ? 'Edit option' : 'Add an option'} onClose=${close}><${Input} label="Name" placeholder="Breath weapon, Healing Word" value=${x.name} set=${up('name')} maxlength="80" />
    <${Select} label="What it costs" value=${x.cost} set=${up('cost')} options=${rules.actions.map(a => [a.id, a.name])} /><${Input} label="What it does" area value=${x.text} set=${up('text')} maxlength="400" />
    <div class="buttons"><button type="button" class="main" onClick=${async () => { if (await tryTo(() => act('option.set', { option: x }))) close(); }}>Save option</button>${o.id && html`<${Sure} onYes=${async () => { if (await tryTo(() => act('option.remove', { id: o.id }))) close(); }}>Remove</${Sure}>`}</div></${Dialog}>`;
}
function Attack({ v, c, act, w, close, edit }) {
  const foes = Object.values(v.monsters).filter(m => !m.down), [monId, setMon] = useState(foes.length === 1 ? foes[0].id : ''), [die, setDie] = useState(''), [dmg, setDmg] = useState('');
  const r = rollFor(v.rules, c, 'attack', w.id), n = parseInt(die, 10), ok = n >= 1 && n <= 20, m = masteryFor(v.rules, c, w);
  return html`<${Dialog} title=${w.name} onClose=${close} cls="ask"><${D20}><b>${ok ? n + r.total : signed(r.total)}</b></${D20}>${w.look && html`<p class="hint">${w.look}</p>`}<p class="lead">Roll a d20 and add ${signed(r.total)} to hit. Damage is ${damageFor(v.rules, c, w)} ${w.type}. ${reachOf(w)}.</p><${Parts} roll=${r} />
    ${m && html`<p class="mastery"><b>${m.name}.</b> ${m.text}</p>`}
    ${foes.length > 0 && html`<${Select} label="Target" value=${monId} set=${setMon} options=${[['', 'Choose a target'], ...foes.map(f => [f.id, f.name + (f.feet != null ? `, ${f.feet} ft` : '')])]} />`}
    <form onSubmit=${async e => { e.preventDefault(); if (ok && await tryTo(() => act('attack.report', { weaponId: w.id, monId, die: n }), 'Attack sent to the DM.')) setDie(''); }}><input class="die" aria-label="Number on your d20" placeholder="Number on the die" inputmode="numeric" value=${die} onInput=${e => setDie(e.target.value.replace(/\D/g, '').slice(0, 2))} /><button class="main" disabled=${!ok}>Send attack</button></form>
    ${monId && html`<form onSubmit=${async e => { e.preventDefault(); if (await tryTo(() => act('attack.report', { weaponId: w.id, monId, step: 'damage', amount: dmg }), 'Damage sent to the DM.')) close(); }}><input class="die" aria-label="Total damage" placeholder="Total damage" inputmode="numeric" value=${dmg} onInput=${e => setDmg(e.target.value.replace(/\D/g, '').slice(0, 3))} /><button class="main" disabled=${!dmg}>Send damage</button></form>`}
    <button type="button" class="quiet" onClick=${() => edit(w)}>Edit this weapon</button></${Dialog}>`;
}

/* ---------- sheet ---------- */
function Sheet({ v, c, act }) {
  const [edit, set] = useState(false), per = v.rules.skills.some(s => s.id === 'perception') && rollFor(v.rules, c, 'skill', 'perception');
  return html`<section><h2>Abilities</h2><${Scores} c=${c} rules=${v.rules} /><p class="hint">Initiative ${signed(rollFor(v.rules, c, 'initiative').total)}, speed ${c.speed} ft${per ? `, passive Perception ${10 + per.total}` : ''}</p></section>
    <section><h2>Trackers</h2><${Trackers} c=${c} act=${act} /></section>
    <section><h2>Skills</h2><${RollList} c=${c} rules=${v.rules} kind="skill" ids=${v.rules.skills.map(s => s.id)} /></section>
    <section><h2>Saves</h2><${RollList} c=${c} rules=${v.rules} kind="save" ids=${v.rules.abilities.map(a => a.id)} /></section>
    ${(c.training ?? trainingOf(c.cls)) && html`<section><h2>Proficiencies</h2><p class="prose">${c.training ?? trainingOf(c.cls)}</p></section>`}
    ${c.text && html`<section><h2>Features and notes</h2><p class="prose">${c.text}</p></section>`}
    <button type="button" class="main" onClick=${() => set(true)}>Edit character</button>
    ${edit && html`<${Dialog} title="Edit character" onClose=${() => set(false)}><${CharEditor} c=${c} rules=${v.rules} act=${act} /></${Dialog}>`}`;
}

/* ---------- bag ---------- */
function Bag({ v, c, act }) {
  const [edit, set] = useState(null), [use, setUse] = useState(null), news = v.notes.filter(n => n.kind === 'item' && !n.read && n.from === 'dm');
  return html`${news.length > 0 && html`<section class="news">${news.map(n => html`<p key=${n.id}>${n.text}</p>`)}<button type="button" onClick=${() => tryTo(() => act('note.read', { ids: news.map(n => n.id) }))}>Got it</button></section>`}
    <section><h2>Items</h2>${c.items.length ? html`<ul class="list">${c.items.map(i => html`<li key=${i.id} class="item"><button type="button" class="name" onClick=${() => set(i)}><span>${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}</span><small>${[i.potion && i.dice && `${i.effect === 'harm' ? 'Damages' : 'Heals'} ${i.dice}`, i.target && `${signed(i.value)}${i.worn ? '' : ' when worn'}`, i.text].filter(Boolean).join('. ')}</small></button>${i.potion && html`<button type="button" onClick=${() => setUse(i.id)}>Use</button>`}</li>`)}</ul>` : html`<p class="hint">Your bag is empty.</p>`}<button type="button" class="quiet" onClick=${() => set(blankItem)}>Add an item</button></section>
    <section><h2>Gold</h2><${Field} label="Gold pieces" type="number" value=${c.gold} onSave=${x => tryTo(() => act('char.update', { patch: { gold: x } }))} /></section>
    ${edit && html`<${ItemForm} title=${edit.id ? 'Edit item' : 'Add an item'} rules=${v.rules} item=${edit} close=${() => set(null)} onSave=${async x => { if (await tryTo(() => act('item.set', { item: x }))) set(null); }} onRemove=${edit.id && (async () => { if (await tryTo(() => act('item.remove', { id: edit.id }))) set(null); })} />`}
    ${use && c.items.some(i => i.id === use) && html`<${Potion} v=${v} c=${c} act=${act} i=${c.items.find(i => i.id === use)} close=${() => setUse(null)} />`}`;
}
function Potion({ v, c, act, i, close }) {
  const [n, set] = useState(''), [target, setT] = useState(''), rolls = i.effect !== 'other', busy = v.combat.phase === 'on';
  const cost = how => v.rules.actions.find(a => a.id === POTION_COST[how]), spent = how => { const a = cost(how); return busy && a && (c.used[a.id] || 0) >= a.max; };
  const go = async how => { if (await tryTo(() => act('item.use', { id: i.id, how, amount: rolls ? n : '', target }), how === 'drink' ? `You drank ${i.name}.` : `You threw ${i.name}.`)) close(); };
  return html`<${Dialog} title=${i.name} onClose=${close}><p>${i.text}</p>${rolls && html`<${Input} label=${`Roll ${i.dice || 'the dice'} and enter the total`} type="number" value=${n} set=${set} />`}
    <h3>Drink it</h3><p class="hint">Bonus action.${spent('drink') ? ' You have already used yours this turn.' : ''}</p><button type="button" class="main" disabled=${spent('drink') || (rolls && !n)} onClick=${() => go('drink')}>Drink</button>
    <h3>Throw it</h3><p class="hint">Action. It still takes effect on whoever it hits.${spent('throw') ? ' You have already used yours this turn.' : ''}</p>
    <${Select} label="Throw at" value=${target} set=${setT} options=${[['', 'Choose a target'], ...Object.values(v.chars).filter(x => x.id !== v.me).map(x => [x.id, x.name]), ...Object.values(v.monsters).filter(m => !m.down).map(m => [m.id, m.name])]} /><button type="button" class="main" disabled=${!target || spent('throw') || (rolls && !n)} onClick=${() => go('throw')}>Throw</button></${Dialog}>`;
}

/* ---------- notes ---------- */
function Notes({ v, act }) {
  const [text, set] = useState(''), notes = v.notes.filter(n => n.kind === 'note').reverse();
  return html`<section><h2>You and the DM</h2><p class="hint">Only you and the DM can see these.</p>
      <${Input} label="Whisper to the DM" area value=${text} set=${set} maxlength="1000" /><button type="button" class="main" disabled=${!text.trim()} onClick=${async () => { if (await tryTo(() => act('note.reply', { text }), 'Note sent.')) set(''); }}>Send note</button>
      <ul class="letters">${notes.map(n => html`<li key=${n.id} class=${n.from}><small>${n.from === 'dm' ? 'From the DM' : 'From you'}, ${ago(n.at)}</small><p>${n.text}</p></li>`)}</ul></section>
    <section><h2>Story so far</h2>${v.sessions.length ? v.sessions.map(s => html`<${Fold} key=${s.id} title=${s.title || 'Untitled session'} side=${html`<small>${niceDate(s.date)}</small>`}><${Summary} s=${s} act=${act} /></${Fold}>`) : html`<p class="hint">Session summaries appear here when the DM shares them.</p>`}</section>
    <section><h2>Rules at this table</h2>${[...HOUSE, ...v.rules.texts].map(r => html`<div key=${r.id} class="rule"><h3>${r.title}</h3><p>${r.text}</p></div>`)}</section>`;
}
function Summary({ s, act }) {
  const [text, set] = useState(s.text), asked = useRef(false);
  useEffect(() => { if (s.text != null) set(s.text); else if (!asked.current) { asked.current = true; act('session.read', { id: s.id }).then(set, e => set(e.message)); } }, [s.text]);
  return html`<p class="prose">${text ?? 'Loading…'}</p>`;
}
