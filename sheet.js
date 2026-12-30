// The character sheet: used by players for themselves and by the DM for anyone.
import { html, useState, Field, Input, Select, Check, Chips, Sure, Dialog, Fold, tryTo, flip, signed, Parts, TARGETS } from './ui.js';
import { rollFor, damageFor, masteryFor, abilityMod, profBonus, healthWord, armorFor, armorList } from './engine.js';
import { WEAPONS, MASTERIES, CONDITIONS } from './rules.js';
import { skinsFor, findSkins, dress, reachOf } from './skins.js';
import { knowsWeapon, knowsArmor, trainingOf } from './classes.js';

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
  return html`<span class="wname">${w.name}<small>${[w.skin && w.skin !== w.name && w.skin, damageFor(rules, c, w) + ' ' + w.type, w.range && w.range + ' ft', w.props].filter(Boolean).join(', ')}</small></span><b class="big">${signed(rollFor(rules, c, 'attack', w.id).total)}</b>${m && html`<span class="mastery"><b>${m.name}.</b> ${m.text}</span>`}`;
}
export function WeaponEditor({ c, rules, act, w, close }) {
  const all = [...rules.weapons, ...WEAPONS];
  const [x, set] = useState(w), up = k => v => set(y => ({ ...y, [k]: v }));
  const pick = name => { const f = all.find(y => y.name === name); if (f) set(y => ({ ...f, base: f.name, skin: '', look: y.look, id: y.id, prof: knowsWeapon(c, f) ?? y.prof, bonus: y.bonus, key: name })); };
  return html`<${Dialog} title=${w.id ? 'Edit weapon' : 'Add a weapon'} onClose=${close}>
    ${!w.id && html`<${Select} label="Start from" value=${x.key || ''} set=${pick} options=${[['', 'Choose a weapon'], ...all.map(y => [y.name, y.name])]} />`}
    <${Input} label="Name" value=${x.name} set=${up('name')} maxlength="80" />
    <div class="row"><${Input} label="Damage" value=${x.damage} set=${up('damage')} placeholder="1d8" /><${Input} label="Type" value=${x.type} set=${up('type')} placeholder="slashing" /></div>
    <div class="row"><${Select} label="Uses" value=${x.ability} set=${up('ability')} options=${[['finesse', 'Best of Str or Dex'], ...rules.abilities.map(a => [a.id, a.name])]} /><${Input} label="Magic bonus" type="number" value=${x.bonus} set=${up('bonus')} /></div>
    <div class="row"><${Select} label="Mastery" value=${x.mastery} set=${up('mastery')} options=${[['', 'None'], ...rules.masteries.map(m => [m.id, m.name]), ...MASTERIES.map(m => [m.id, m.name])]} /><${Input} label="Range" value=${x.range} set=${up('range')} placeholder="80/320" /></div>
    <${Input} label="Properties" value=${x.props} set=${up('props')} /><${Input} label="What does it look like?" area value=${x.look} set=${up('look')} maxlength="300" />
    <${Check} label="Proficient with this weapon" on=${x.prof} set=${up('prof')} />
    <div class="buttons"><button type="button" class="main" onClick=${async () => { if (await tryTo(() => act('weapon.set', { charId: c.id, weapon: x }))) close(); }}>Save weapon</button>${w.id && html`<${Sure} onYes=${async () => { if (await tryTo(() => act('weapon.remove', { charId: c.id, id: w.id }))) close(); }}>Remove</${Sure}>`}</div></${Dialog}>`;
}
// A weapon picked by theme. The app works out the numbers from what the character is trained with.
export function OwnWeapon({ c, rules, act, w, close, byHand }) {
  const all = skinsFor(rules), [skin, setSkin] = useState(null), [find, setFind] = useState(''), [picking, setPicking] = useState(!w.id);
  const [x, set] = useState({ name: w.id ? w.name : '', look: w.look || '', bonus: w.bonus || '' }), up = k => v => set(y => ({ ...y, [k]: v }));
  const kind = skin?.name || w.skin || w.name, fresh = skin && dress(c, skin), made = (fresh || w.id) && { ...w, ...fresh, name: x.name.trim() || kind, look: x.look, bonus: x.bonus };
  const pick = s => { setSkin(s); setPicking(false); setFind(''); };
  const save = () => tryTo(async () => { await act('weapon.set', { charId: c.id, weapon: made }); close(); });
  const m = made && masteryFor(rules, c, made), hits = picking ? findSkins(all, find) : [], groups = [...new Set(hits.map(s => s.group))];
  return html`<${Dialog} title=${w.id ? 'Edit weapon' : 'Add your weapon'} onClose=${close}>
    ${picking ? html`<${Input} label="What weapon do you want?" placeholder="Search for katana, revolver, umbrella" value=${find} set=${setFind} maxlength="40" />
      <div class="skins">${groups.map(g => html`<section key=${g}><h3>${g}</h3><div>${hits.filter(s => s.group === g).map(s => html`<button type="button" key=${s.name} onClick=${() => pick(s)}>${s.name}</button>`)}</div></section>`)}
        ${!hits.length && html`<p class="hint">That one isn't on the list. Pick the closest thing to it, and you can type your own name next.</p>`}</div>
      ${byHand && html`<button type="button" class="quiet" onClick=${byHand}>Type the numbers myself</button>`}`
    : !made ? html`<p class="tip">Your character isn't trained with any weapons, so there are no numbers to use.</p><button type="button" class="quiet" onClick=${() => setPicking(true)}>Pick another weapon</button>`
    : html`<div class="auto"><p class="kind"><b>${kind}</b><button type="button" class="quiet" onClick=${() => setPicking(true)}>Pick another weapon</button></p>
        <p><b>${signed(rollFor(rules, { ...c, weapons: [{ ...made, id: 'new', bonus: Number(x.bonus) || 0 }] }, 'attack', 'new').total)}</b> to hit, <b>${damageFor(rules, c, { ...made, bonus: Number(x.bonus) || 0 })} ${made.type}</b></p><p>${reachOf(made)}</p>${made.props && html`<p>${made.props}</p>`}${m && html`<p><b>${m.name}.</b> ${m.text}</p>`}</div>
      ${fresh && made.base !== kind && html`<p class="hint">Dice and reach come from a ${made.base.toLowerCase()}, the best match your character is trained with.</p>`}
      <${Input} label="What do you call it?" placeholder=${kind} value=${x.name} set=${up('name')} maxlength="80" />
      <${Input} label="What does it look like?" area value=${x.look} set=${up('look')} maxlength="300" />
      <${Input} label="Magic bonus, if it has one" placeholder="0" value=${x.bonus} set=${up('bonus')} />
      <div class="buttons"><button type="button" class="main" onClick=${save}>Save weapon</button>${w.id && html`<${Sure} onYes=${async () => { if (await tryTo(() => act('weapon.remove', { charId: c.id, id: w.id }))) close(); }}>Remove</${Sure}>`}</div>`}</${Dialog}>`;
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

/* ---------- armor ---------- */
// onSave gets a patch: {armor} for worked-out armor class, or {armor: null, ac} for a fixed number.
export function ArmorPicker({ c, rules, onSave }) {
  const w = c.armor, all = armorList(rules), a = w && all.find(x => x.id === w.id), ac = armorFor(rules, c), up = p => onSave({ armor: { id: 'none', shield: false, bonus: 0, ...w, ...p } });
  return html`<div class="armor"><p class="huge">${ac.total}</p><${Parts} roll=${ac} plain />
    <${Select} label="Wearing" value=${w ? (a ? w.id : 'none') : 'fixed'} set=${id => (id === 'fixed' ? onSave({ armor: null, ac: ac.total }) : up({ id }))} options=${[...all.map(x => [x.id, x.name]), ['fixed', 'Type my own number']]} />
    ${w ? html`${!a?.noShield && html`<${Check} label="Carrying a shield, +2" on=${w.shield} set=${v => up({ shield: v })} />`}<${Field} label="Extra bonus, for magic or homebrew" type="number" placeholder="0" value=${w.bonus || ''} onSave=${v => up({ bonus: v })} />`
      : html`<${Field} label="Armor class" type="number" value=${c.ac} onSave=${v => onSave({ ac: v })} />`}
    ${a && !knowsArmor(c.cls, a.group) && html`<p class="tip">The ${c.cls} class isn't trained in ${a.group} armor.</p>`}
    ${a?.str && (c.abilities.str || 10) < a.str && html`<p class="hint">Needs Strength ${a.str}, or you move 10 ft slower.</p>`}${a?.noisy && html`<p class="hint">You have disadvantage on Stealth checks in this armor.</p>`}</div>`;
}

/* ---------- the editor ---------- */
export function CharEditor({ c, rules, act }) {
  const save = patch => tryTo(() => act('char.update', { charId: c.id, patch }));
  const num = (k, label) => html`<${Field} label=${label} type="number" value=${c[k]} onSave=${v => save({ [k]: v })} />`;
  return html`<div class="row"><${Field} label="Character" value=${c.name} onSave=${v => save({ name: v })} maxlength="40" /><${Field} label="Player" value=${c.player} onSave=${v => save({ player: v })} maxlength="40" /></div>
    <div class="row"><${Field} label="Class" value=${c.cls} onSave=${v => save({ cls: v })} maxlength="40" />${num('level', 'Level')}</div>
    <div class="row three">${num('maxHp', 'Max hit points')}${num('temp', 'Temporary HP')}${num('speed', 'Speed (ft)')}</div>
    <div class="row"><${Field} label=${'Proficiency'} type="number" value=${c.prof} placeholder=${signed(profBonus({ prof: rules.prof }, { ...c, prof: null }))} onSave=${v => save({ prof: v })} />${num('initBonus', 'Initiative bonus')}</div>
    <h3>Armor class</h3><${ArmorPicker} c=${c} rules=${rules} onSave=${save} />
    <h3>Ability scores and saves</h3>
    <ul class="editrows">${rules.abilities.map(a => html`<li key=${a.id}><span>${a.name}</span><${Field} hideLabel label=${a.name + ' score'} type="number" value=${c.abilities[a.id] ?? 10} onSave=${v => save({ abilities: { [a.id]: v } })} /><${Check} label="Save" on=${!!c.saves[a.id]} set=${v => save({ saves: { [a.id]: v } })} /></li>`)}</ul>
    <h3>Skills</h3>
    <ul class="editrows">${rules.skills.map(s => html`<li key=${s.id}><span>${s.name}</span><select aria-label=${s.name + ' training'} value=${c.skills[s.id] || 0} onChange=${e => save({ skills: { [s.id]: Number(e.target.value) } })}>${TRAINING.map(([v, t]) => html`<option value=${v} selected=${v === (c.skills[s.id] || 0)}>${t}</option>`)}</select><${Field} hideLabel label=${s.name + ' extra bonus'} type="number" placeholder="+0" value=${c.skillBonus[s.id] || ''} onSave=${v => save({ skillBonus: { [s.id]: v } })} /></li>`)}</ul>
    <${Field} label="Armor, weapon and tool proficiencies" area value=${c.training ?? trainingOf(c.cls)} onSave=${v => save({ training: v })} />
    <${Field} label="Features, spells and notes" area value=${c.text} onSave=${v => save({ text: v })} />`;
}
export { healthWord };
