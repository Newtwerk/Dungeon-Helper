// The character sheet: used by players for themselves and by the DM for anyone.
import { html, useState, Field, Input, Select, Check, Chips, Sure, Dialog, Fold, tryTo, flip, signed, TARGETS } from './ui.js';
import { rollFor, damageFor, masteryFor, abilityMod, profBonus, healthWord } from './engine.js';
import { WEAPONS, MASTERIES, CLASSES, CONDITIONS } from './rules.js';

const TRAINING = [[0, 'Not proficient'], [0.5, 'Half'], [1, 'Proficient'], [2, 'Expertise']];

export function Scores({ c, rules }) {
  return html`<div class="scores">${rules.abilities.map(a => html`<div key=${a.id}><span>${a.name}</span><b>${signed(abilityMod(c, a.id))}</b><small>${c.abilities[a.id] ?? 10}</small></div>`)}</div>`;
}
export function RollList({ c, rules, kind, ids }) {
  return html`<ul class="rolls">${ids.map(id => { const r = rollFor(rules, c, kind, id); return r && html`<li key=${id} class=${(kind === 'skill' ? c.skills[id] : c.saves[id]) ? 'trained' : ''}><span>${kind === 'save' ? rules.abilities.find(a => a.id === id).name : r.label}</span><b>${signed(r.total)}</b></li>`; })}</ul>`;
}
export function Trackers({ c, act }) {
  const [edit, set] = useState(null);
  return html`${c.resources.map(r => html`<div class="tracker" key=${r.id}><button type="button" class="name" onClick=${() => set(r)}>${r.name}<small>${{ long: 'Back on a long rest', short: 'Back on a short rest', turn: 'Back each turn' }[r.reset]}</small></button>
    ${r.max <= 6 ? html`<div class="pips">${Array.from({ length: r.max }, (_, i) => html`<button type="button" key=${i} class="pip" aria-pressed=${i < r.max - r.used} aria-label=${`${r.name} ${i + 1} of ${r.max}, ${i < r.max - r.used ? 'ready' : 'used'}`} onClick=${() => tryTo(() => act('resource.set', { charId: c.id, resource: { ...r, used: i < r.max - r.used ? r.max - i : r.max - i - 1 } }))}></button>`)}</div>`
      : html`<div class="count"><button type="button" aria-label=${'Use one ' + r.name} disabled=${r.used >= r.max} onClick=${() => tryTo(() => act('resource.set', { charId: c.id, resource: { ...r, used: r.used + 1 } }))}>−</button><b>${r.max - r.used}</b><button type="button" aria-label=${'Get back one ' + r.name} disabled=${!r.used} onClick=${() => tryTo(() => act('resource.set', { charId: c.id, resource: { ...r, used: r.used - 1 } }))}>+</button></div>`}</div>`)}
    <button type="button" class="quiet" onClick=${() => set({ name: '', max: 1, used: 0, reset: 'long' })}>Add a tracker</button>
    ${edit && html`<${EditTracker} r=${edit} c=${c} act=${act} close=${() => set(null)} />`}`;
}
function EditTracker({ r, c, act, close }) {
  const [x, set] = useState(r), up = k => v => set({ ...x, [k]: v });
  return html`<${Dialog} title=${r.id ? 'Edit tracker' : 'Add a tracker'} onClose=${close}><${Input} label="Name" placeholder="Rage, 1st-level spell slots" value=${x.name} set=${up('name')} maxlength="80" /><div class="row"><${Input} label="How many" type="number" value=${x.max} set=${up('max')} /><${Select} label="Comes back" value=${x.reset} set=${up('reset')} options=${[['long', 'On a long rest'], ['short', 'On a short rest'], ['turn', 'Each turn']]} /></div>
    <div class="buttons"><button type="button" class="main" onClick=${async () => { if (await tryTo(() => act('resource.set', { charId: c.id, resource: x }))) close(); }}>Save tracker</button>${r.id && html`<${Sure} onYes=${async () => { if (await tryTo(() => act('resource.remove', { charId: c.id, id: r.id }))) close(); }}>Remove</${Sure}>`}</div></${Dialog}>`;
}
export function Conditions({ list, onSave }) {
  const [on, set] = useState(false);
  return html`<div class="conds">${list.map(x => html`<span key=${x} class="tag">${x}</span>`)}<button type="button" class="quiet" onClick=${() => set(true)}>${list.length ? 'Change' : 'Add a condition'}</button></div>
    ${on && html`<${Dialog} title="Conditions" onClose=${() => set(false)}><${Chips} label="Conditions" options=${[...new Set([...CONDITIONS, ...list])].map(x => [x, x])} value=${list} toggle=${v => onSave(flip(list, v))} /></${Dialog}>`}`;
}

/* ---------- weapons ---------- */
export function WeaponLines({ c, rules, w }) {
  const m = masteryFor(rules, c, w);
  return html`<span class="wname">${w.name}<small>${[damageFor(rules, c, w) + ' ' + w.type, w.range && w.range + ' ft', w.props].filter(Boolean).join(', ')}</small></span><b class="big">${signed(rollFor(rules, c, 'attack', w.id).total)}</b>${m && html`<span class="mastery"><b>${m.name}.</b> ${m.text}</span>`}`;
}
export function WeaponEditor({ c, rules, act, w, close }) {
  const all = [...rules.weapons, ...WEAPONS];
  const [x, set] = useState(w), up = k => v => set(y => ({ ...y, [k]: v }));
  const pick = name => { const f = all.find(y => y.name === name); if (f) set(y => ({ ...f, id: y.id, prof: y.prof, bonus: y.bonus, key: name })); };
  return html`<${Dialog} title=${w.id ? 'Edit weapon' : 'Add a weapon'} onClose=${close}>
    ${!w.id && html`<${Select} label="Start from" value=${x.key || ''} set=${pick} options=${[['', 'Choose a weapon'], ...all.map(y => [y.name, y.name])]} />`}
    <${Input} label="Name" value=${x.name} set=${up('name')} maxlength="80" />
    <div class="row"><${Input} label="Damage" value=${x.damage} set=${up('damage')} placeholder="1d8" /><${Input} label="Type" value=${x.type} set=${up('type')} placeholder="slashing" /></div>
    <div class="row"><${Select} label="Uses" value=${x.ability} set=${up('ability')} options=${[['finesse', 'Best of Str or Dex'], ...rules.abilities.map(a => [a.id, a.name])]} /><${Input} label="Magic bonus" type="number" value=${x.bonus} set=${up('bonus')} /></div>
    <div class="row"><${Select} label="Mastery" value=${x.mastery} set=${up('mastery')} options=${[['', 'None'], ...rules.masteries.map(m => [m.id, m.name]), ...MASTERIES.map(m => [m.id, m.name])]} /><${Input} label="Range" value=${x.range} set=${up('range')} placeholder="80/320" /></div>
    <${Input} label="Properties" value=${x.props} set=${up('props')} />
    <${Check} label="Proficient with this weapon" on=${x.prof} set=${up('prof')} />
    <div class="buttons"><button type="button" class="main" onClick=${async () => { if (await tryTo(() => act('weapon.set', { charId: c.id, weapon: x }))) close(); }}>Save weapon</button>${w.id && html`<${Sure} onYes=${async () => { if (await tryTo(() => act('weapon.remove', { charId: c.id, id: w.id }))) close(); }}>Remove</${Sure}>`}</div></${Dialog}>`;
}
export const blankWeapon = { name: '', damage: '1d6', type: '', ability: 'str', props: '', range: '', mastery: '', prof: true, bonus: 0 };

/* ---------- items ---------- */
export const blankItem = { name: '', qty: 1, text: '', potion: false, dice: '', effect: 'heal', target: '', value: 0, worn: false };
export function ItemForm({ rules, item, onSave, onRemove, close, title, verb = 'Save item' }) {
  const [x, set] = useState(item), up = k => v => set(y => ({ ...y, [k]: v }));
  return html`<${Dialog} title=${title} onClose=${close}>
    <div class="row wide1"><${Input} label="Name" value=${x.name} set=${up('name')} maxlength="80" /><${Input} label="How many" type="number" value=${x.qty} set=${up('qty')} /></div>
    <${Input} label="Description" area value=${x.text} set=${up('text')} maxlength="400" />
    <${Check} label="This is a potion" on=${x.potion} set=${v => set(y => ({ ...y, potion: v, dice: v && !y.dice ? '2d4+2' : y.dice }))} />
    ${x.potion ? html`<div class="row"><${Select} label="Effect" value=${x.effect} set=${up('effect')} options=${[['heal', 'Heals'], ['harm', 'Damages'], ['other', 'Something else']]} />${x.effect !== 'other' && html`<${Input} label="Dice" value=${x.dice} set=${up('dice')} placeholder="2d4+2" />`}</div>`
      : html`<div class="row"><${Select} label="Adds to a roll or armor class" value=${x.target} set=${up('target')} options=${[['', 'Nothing'], ...TARGETS(rules)]} />${x.target && html`<${Input} label="Bonus" value=${x.value} set=${up('value')} placeholder="1 or -1" />`}</div>${x.target && html`<${Check} label="Wearing or holding it now" on=${x.worn} set=${up('worn')} />`}`}
    <div class="buttons"><button type="button" class="main" onClick=${() => onSave(x)}>${verb}</button>${onRemove && html`<${Sure} onYes=${onRemove}>Remove</${Sure}>`}</div></${Dialog}>`;
}

/* ---------- the editor ---------- */
export function CharEditor({ c, rules, act }) {
  const save = patch => tryTo(() => act('char.update', { charId: c.id, patch }));
  const num = (k, label) => html`<${Field} label=${label} type="number" value=${c[k]} onSave=${v => save({ [k]: v })} />`;
  return html`<div class="row"><${Field} label="Character" value=${c.name} onSave=${v => save({ name: v })} maxlength="40" /><${Field} label="Player" value=${c.player} onSave=${v => save({ player: v })} maxlength="40" /></div>
    <div class="row"><${Field} label="Class" value=${c.cls} onSave=${v => save({ cls: v })} maxlength="40" />${num('level', 'Level')}</div>
    <div class="row three">${num('maxHp', 'Max hit points')}${num('ac', 'Armor class')}${num('speed', 'Speed (ft)')}</div>
    <div class="row three">${num('temp', 'Temporary HP')}<${Field} label=${'Proficiency'} type="number" value=${c.prof} placeholder=${signed(profBonus({ prof: rules.prof }, { ...c, prof: null }))} onSave=${v => save({ prof: v })} />${num('initBonus', 'Initiative bonus')}</div>
    <h3>Ability scores and saves</h3>
    <ul class="editrows">${rules.abilities.map(a => html`<li key=${a.id}><span>${a.name}</span><${Field} hideLabel label=${a.name + ' score'} type="number" value=${c.abilities[a.id] ?? 10} onSave=${v => save({ abilities: { [a.id]: v } })} /><${Check} label="Save" on=${!!c.saves[a.id]} set=${v => save({ saves: { [a.id]: v } })} /></li>`)}</ul>
    <h3>Skills</h3>
    <ul class="editrows">${rules.skills.map(s => html`<li key=${s.id}><span>${s.name}</span><select aria-label=${s.name + ' training'} value=${c.skills[s.id] || 0} onChange=${e => save({ skills: { [s.id]: Number(e.target.value) } })}>${TRAINING.map(([v, t]) => html`<option value=${v} selected=${v === (c.skills[s.id] || 0)}>${t}</option>`)}</select><${Field} hideLabel label=${s.name + ' extra bonus'} type="number" placeholder="+0" value=${c.skillBonus[s.id] || ''} onSave=${v => save({ skillBonus: { [s.id]: v } })} /></li>`)}</ul>
    <${Field} label="Features, spells and notes" area value=${c.text} onSave=${v => save({ text: v })} />`;
}
export function NewCharacter({ rules, onMake, close }) {
  const [x, set] = useState({ name: '', player: '', cls: 'Fighter', level: 1, ac: 10, abilities: Object.fromEntries(rules.abilities.map(a => [a.id, 10])), skills: {} });
  const up = k => v => set(y => ({ ...y, [k]: v }));
  const con = Math.floor(((parseInt(x.abilities.con, 10) || 10) - 10) / 2), die = CLASSES[x.cls]?.[0] || 8, lvl = Math.max(1, parseInt(x.level, 10) || 1);
  const guess = Math.max(1, die + con + (lvl - 1) * Math.max(1, die / 2 + 1 + con));
  const make = () => { const hp = parseInt(x.maxHp, 10) || guess; onMake({ ...x, maxHp: hp, hp, saves: Object.fromEntries((CLASSES[x.cls] || []).slice(1).map(a => [a, true])) }); };
  return html`<${Dialog} title="New character" onClose=${close}>
    <div class="row"><${Input} label="Character name" value=${x.name} set=${up('name')} maxlength="40" /><${Input} label="Player" value=${x.player} set=${up('player')} maxlength="40" /></div>
    <label class="field"><span>Class</span><input list="classes" value=${x.cls} onFocus=${e => e.target.select()} onInput=${e => up('cls')(e.target.value)} /><datalist id="classes">${Object.keys(CLASSES).map(k => html`<option value=${k} />`)}</datalist></label>
    <div class="row three"><${Input} label="Level" type="number" value=${x.level} set=${up('level')} /><${Input} label="Hit points" type="number" placeholder=${guess} value=${x.maxHp ?? ''} set=${up('maxHp')} /><${Input} label="Armor class" type="number" value=${x.ac} set=${up('ac')} /></div>
    <div class="row three">${rules.abilities.map(a => html`<${Input} key=${a.id} label=${a.name} type="number" value=${x.abilities[a.id]} set=${v => set(y => ({ ...y, abilities: { ...y.abilities, [a.id]: v } }))} />`)}</div>
    <h3>Skills you're proficient in</h3>
    <${Chips} label="Skill proficiencies" options=${rules.skills.map(s => [s.id, s.name])} value=${Object.keys(x.skills).filter(k => x.skills[k])} toggle=${v => set(y => ({ ...y, skills: { ...y.skills, [v]: y.skills[v] ? 0 : 1 } }))} />
    <p class="hint">Saves come from your class. You can change everything later, and add weapons and items.</p>
    <div class="buttons"><button type="button" class="main" onClick=${make}>Create character</button></div></${Dialog}>`;
}
export { healthWord };
