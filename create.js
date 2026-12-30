// The new character screen: class, scores by point buy or by rolling, and skills.
import { html, useState, Input, Select, Check, Chips, Dialog, Fold, flip, tryTo, signed } from './ui.js';
import { POINT_BUY as PB } from './rules.js';
import { CLASSES, BACKGROUNDS, startArmor, trainingOf, weaponText } from './classes.js';
import { ArmorPicker } from './sheet.js';
import { spent, suggest, advice, modOf } from './points.js';

const OTHER = 'other', num = v => parseInt(v, 10) || 0;

export function NewCharacter({ rules, onMake, close }) {
  const six = rules.abilities.filter(a => ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(a.id)), extra = rules.abilities.filter(a => !six.includes(a)), nameOf = id => rules.abilities.find(a => a.id === id)?.name || id;
  const fill = v => Object.fromEntries(rules.abilities.map(a => [a.id, v]));
  const [x, set] = useState({ name: '', player: '', level: 1, ac: 10, armor: { id: 'none', shield: false, bonus: 0 } }), up = k => v => set(y => ({ ...y, [k]: v }));
  const [cls, setCls] = useState(''), [own, setOwn] = useState({ name: '', die: '8', saves: [], main: '', count: '2', training: '' }), [details, setDetails] = useState(false);
  const [picks, setPicks] = useState([]), [back, setBack] = useState(''), [backPicks, setBackPicks] = useState([]), [short, setShort] = useState(false);
  const [rolling, setRolling] = useState(false), [bought, setBought] = useState(fill(PB.min)), [rolled, setRolled] = useState(fill('')), [bonus, setBonus] = useState(fill(0)), [others, setOthers] = useState(fill(10));

  const base = a => (rolling ? num(rolled[a]) : bought[a]), total = a => base(a) + num(bonus[a]);
  const builds = cls === OTHER ? (own.main ? [[nameOf(own.main) + ' first', [own.main, 'con', 'dex', 'wis', 'cha', 'int', 'str'].filter((a, i, l) => l.indexOf(a) === i).join(' ')]] : []) : CLASSES[cls]?.builds || [];
  const ids = six.map(a => a.id), order = (builds.find(([, o]) => ids.every(id => bought[id] === suggest(o.split(' '))[id])) || builds[0])?.[1].split(' ') || [];
  const left = PB.points - spent(ids.map(id => bought[id])), tip = !rolling && advice({ scores: bought, bonus, order: order.filter(id => ids.includes(id)), left });
  const step = (id, d) => setBought(b => ({ ...b, [id]: b[id] + d })), canUp = id => bought[id] < PB.max && PB.cost[bought[id] + 1] - PB.cost[bought[id]] <= left;

  // Class skills come from the class's own list; background skills can be any. Nobody gets the same skill twice.
  const from = CLASSES[cls]?.skills[1], open = rules.skills.filter(s => !cls ? false : cls === OTHER || from === 'any' || from.split(' ').includes(s.id)), count = Math.min(open.length, cls === OTHER ? num(own.count) : CLASSES[cls]?.skills[0] || 0);
  const need = count - picks.length, backMax = Math.min(rules.skills.length, num(rules.backgroundSkills ?? 2)), backNeed = backMax - backPicks.length, listOf = l => l.map(s => [s.id, s.name]);
  const choose = v => { setCls(v); setShort(false); set(y => (y.armor && ['none', 'barbarian', 'monk'].includes(y.armor.id) ? { ...y, armor: { ...y.armor, id: startArmor(v) } } : y)); const l = CLASSES[v]?.skills[1]; setPicks(p => (v === OTHER || l === 'any' ? p : p.filter(id => l?.split(' ').includes(id))).slice(0, CLASSES[v]?.skills[0] ?? num(own.count))); };
  const chooseBack = v => { const l = (BACKGROUNDS[v] || '').split(' ').filter(id => rules.skills.some(s => s.id === id)).slice(0, backMax); setBack(v); setBackPicks(l); setPicks(p => p.filter(id => !l.includes(id))); };

  const die = cls === OTHER ? num(own.die) : CLASSES[cls]?.die || 8, lvl = Math.max(1, num(x.level)), con = modOf(total('con') || 10), guess = Math.max(1, die + con + (lvl - 1) * Math.max(1, die / 2 + 1 + con));
  const make = () => tryTo(async () => {
    if (!x.name.trim()) throw new Error('Give your character a name.');
    if (!cls) throw new Error('Choose a class.');
    if (cls === OTHER && !own.name.trim()) throw new Error('Type the name of your class.');
    if (rolling && ids.some(id => num(rolled[id]) < 3 || num(rolled[id]) > 18)) throw new Error('Enter a rolled score from 3 to 18 for every ability.');
    if ((need > 0 || backNeed > 0) && !short) { setShort(true); throw new Error('You still have skills to choose. Tap again to create the character without them.'); }
    const hp = num(x.maxHp) || guess, saves = cls === OTHER ? own.saves : CLASSES[cls].saves;
    await onMake({ ...x, cls: cls === OTHER ? own.name : cls, maxHp: hp, hp, rolled: rolling, training: cls === OTHER ? own.training : trainingOf(cls), skills: Object.fromEntries([...picks, ...backPicks].map(id => [id, 1])), abilities: { ...Object.fromEntries(ids.map(id => [id, total(id)])), ...Object.fromEntries(extra.map(a => [a.id, others[a.id]])) }, saves: Object.fromEntries(saves.map(a => [a, true])) });
  });

  return html`<${Dialog} title="New character" onClose=${close}>
    <div class="row"><${Input} label="Character name" value=${x.name} set=${up('name')} maxlength="40" /><${Input} label="Player" value=${x.player} set=${up('player')} maxlength="40" /></div>
    <${Select} label="Class" value=${cls} set=${choose} options=${[['', 'Choose a class'], ...Object.keys(CLASSES).map(c => [c, c]), [OTHER, 'Custom class']]} />
    <button type="button" class="quiet" onClick=${() => setDetails(true)}>${CLASSES[cls] ? cls + ' details' : 'Read about each class'}</button>
    ${details && html`<${ClassDetails} at=${cls} nameOf=${nameOf} rules=${rules} close=${() => setDetails(false)} pick=${v => { choose(v); setDetails(false); }} />`}
    ${CLASSES[cls] && html`<div class="auto"><p><b>Filled in for you</b></p><p class="prose">Saves: ${CLASSES[cls].saves.map(nameOf).join(' and ')}.${'\n' + trainingOf(cls)}</p></div>`}
    ${cls === OTHER && html`<${Input} label="Custom class name" value=${own.name} set=${v => setOwn({ ...own, name: v })} maxlength="40" />
      <div class="row"><${Select} label="Hit die" value=${own.die} set=${v => setOwn({ ...own, die: v })} options=${['6', '8', '10', '12'].map(d => [d, 'd' + d])} /><${Select} label="Main ability" value=${own.main} set=${v => setOwn({ ...own, main: v })} options=${[['', 'Choose one'], ...six.map(a => [a.id, a.name])]} /></div>
      <h3>Saves it's proficient in</h3><${Chips} label="Save proficiencies" options=${rules.abilities.map(a => [a.id, a.name])} value=${own.saves} toggle=${v => setOwn(o => ({ ...o, saves: o.saves.includes(v) ? o.saves.filter(s => s !== v) : [...o.saves, v] }))} />
      <${Input} label="Armor, weapons and tools it can use" area value=${own.training} set=${v => setOwn({ ...own, training: v })} maxlength="600" />
      <${Select} label="How many class skills" value=${own.count} set=${v => { setOwn({ ...own, count: v }); setPicks(p => p.slice(0, num(v))); }} options=${['0', '1', '2', '3', '4', '5', '6'].map(n => [n, n])} />`}

    <h3>Ability scores</h3>
    <${Check} label="Roll for stats" on=${rolling} set=${setRolling} />
    ${rolling ? html`<p class="witness">The DM must witness your roll!</p><p class="hint">Roll four d6, drop the lowest and add up the rest. Do that six times, then put each total where you want it.</p>`
      : html`<p class="points" role="status"><b>${left}</b> of ${PB.points} points left</p>
        ${builds.length > 0 ? html`<div class="buttons">${builds.map(([label, o]) => html`<button type="button" key=${label} onClick=${() => setBought(b => ({ ...b, ...suggest(o.split(' ')) }))}>Suggest: ${label}</button>`)}</div>` : html`<p class="hint">${cls === OTHER ? 'Choose a main ability to get a suggestion.' : 'Choose a class to get suggestions.'}</p>`}`}
    <ul class="buy">${six.map(a => html`<li key=${a.id}><span><b>${a.name}</b><small>${base(a.id) ? `Total ${total(a.id)}, ${signed(modOf(total(a.id)))}` : 'Not rolled yet'}</small></span>
      ${rolling ? html`<input inputmode="numeric" aria-label=${a.name + ' roll'} placeholder="Roll" value=${rolled[a.id]} onInput=${e => setRolled({ ...rolled, [a.id]: e.target.value.replace(/\D/g, '').slice(0, 2) })} />`
        : html`<div class="step"><button type="button" aria-label=${'Lower ' + a.name} disabled=${bought[a.id] <= PB.min} onClick=${() => step(a.id, -1)}>−</button><b>${bought[a.id]}</b><button type="button" aria-label=${'Raise ' + a.name} disabled=${!canUp(a.id)} onClick=${() => step(a.id, 1)}>+</button></div>`}
      <select aria-label=${a.name + ' bonus'} value=${String(bonus[a.id])} onChange=${e => setBonus({ ...bonus, [a.id]: e.target.value })}>${[-2, -1, 0, 1, 2, 3, 4, 5, 6].map(n => html`<option value=${String(n)} selected=${n === num(bonus[a.id])}>${signed(n)}</option>`)}</select></li>`)}</ul>
    ${tip && html`<p class="tip">${tip.up ? `Raise ${nameOf(tip.id)} to ${tip.up} for ${tip.cost} ${tip.cost > 1 ? 'points' : 'point'}. Its modifier becomes ${signed(tip.mod)}.` : tip.left ? `Your last ${tip.left > 1 ? tip.left + ' points' : 'point'} can't raise a modifier, so spend ${tip.left > 1 ? 'them' : 'it'} anywhere.` : 'All your points are spent.'}</p>`}
    <p class="hint">The last box is for bonuses from your race, or from ability increases if you start at a higher level.</p>
    ${extra.length > 0 && html`<div class="row three">${extra.map(a => html`<${Input} key=${a.id} label=${a.name} type="number" value=${others[a.id]} set=${v => setOthers({ ...others, [a.id]: v })} />`)}</div>`}

    <div class="row"><${Input} label="Level" type="number" value=${x.level} set=${up('level')} /><${Input} label="Hit points" type="number" placeholder=${guess} value=${x.maxHp ?? ''} set=${up('maxHp')} /></div>
    <h3>Armor class</h3>
    <${ArmorPicker} rules=${rules} onSave=${p => set(y => ({ ...y, ...p }))} c=${{ cls, ac: num(x.ac), armor: x.armor, items: [], abilities: { ...others, ...Object.fromEntries(ids.map(id => [id, total(id) || 10])) } }} />
    <h3>Class skills</h3>
    ${!cls ? html`<p class="hint">Choose a class to see its skills.</p>` : html`<${Left} n=${need} of=${count} />
      <${Chips} label="Class skills" options=${listOf(open.filter(s => !backPicks.includes(s.id)))} value=${picks} max=${count} toggle=${v => setPicks(flip(picks, v))} />`}
    ${CLASSES[cls]?.expertise && html`<p class="hint">Rogues also double their bonus in two proficiencies. Set those to Expertise under Edit character.</p>`}
    ${backMax > 0 && html`<h3>Background skills</h3>
    <${Select} label="Background" value=${back} set=${chooseBack} options=${[['', `Skip it and pick any ${backMax}`], ...Object.entries(BACKGROUNDS).map(([b, l]) => [b, `${b}: ${l.split(' ').map(id => rules.skills.find(s => s.id === id)?.name).filter(Boolean).join(', ')}`])]} />
    <${Left} n=${backNeed} of=${backMax} />
    <${Chips} label="Background skills" options=${listOf(rules.skills.filter(s => !picks.includes(s.id)))} value=${backPicks} max=${backMax} toggle=${v => setBackPicks(flip(backPicks, v))} />`}
    <p class="hint">You can change everything later, add skills from your race, and add weapons and items.</p>
    <div class="buttons"><button type="button" class="main" onClick=${make}>Create character</button></div></${Dialog}>`;
}

const Left = ({ n, of }) => html`<p class="points" role="status">${n > 0 ? html`<b>${n}</b> of ${of} left to choose` : of ? `All ${of} chosen` : 'None to choose'}</p>`;

function ClassDetails({ at, nameOf, rules, close, pick }) {
  const row = (k, v) => html`<p><b>${k}</b><br />${v[0].toUpperCase() + v.slice(1)}</p>`;
  return html`<${Dialog} title="Classes" cls="details" onClose=${close}>${Object.entries(CLASSES).map(([k, x]) => html`<${Fold} key=${k} title=${k} start=${k === at} side=${html`<small>d${x.die} hit die</small>`}>
    <p>${x.plays}</p>${row('Weapons', weaponText(k))}${row('Armor', x.armor)}${row('Magic', x.magic)}${x.tools && row('Tools and languages', x.tools)}${row('Saves', x.saves.map(nameOf).join(' and '))}
    ${row(`Skills, choose ${x.skills[0]}`, x.skills[1] === 'any' ? 'Any' : x.skills[1].split(' ').map(id => rules.skills.find(s => s.id === id)?.name).filter(Boolean).join(', '))}
    <button type="button" class="main" onClick=${() => pick(k)}>Choose ${k}</button></${Fold}>`)}</${Dialog}>`;
}
