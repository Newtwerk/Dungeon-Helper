// The game itself: pure state changes, with no network and no screen.
// The DM's device, the sample game and the tests all run this file, so a rule has one home.
import { STANDARD, MASTERIES, ARMORS, SHIELD, POTION_COST, CONDITIONS } from './rules.js';

export class GameError extends Error {}
const fail = m => { throw new GameError(m); };
export const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const str = (v, max = 80) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').trim().slice(0, max);
const int = (v, lo, hi, dflt = 0) => { const n = Math.round(Number(v)); return v === '' || v == null || !Number.isFinite(n) ? dflt : Math.min(hi, Math.max(lo, n)); };
const need = (v, what) => str(v) || fail(`${what} needs a name.`);
const okId = v => (typeof v === 'string' && /^[a-z0-9]{1,24}$/.test(v) ? v : uid());
const upsert = (list, x, cap) => { const i = list.findIndex(y => y.id === x.id); if (i >= 0) list[i] = x; else { if (list.length >= cap) fail('That list is full.'); list.push(x); } };
export const signed = n => (n < 0 ? '−' + -n : '+' + n);

/* ---------- cleaning what comes in ---------- */
const targetOk = t => (typeof t === 'string' && /^(all|attack|damage|save|check|initiative|ac|(skill|save|check):[a-z0-9]{1,24})$/.test(t) ? t : 'all');
const cleanWeapon = w => ({
  id: okId(w.id), name: need(w.name, 'The weapon'), damage: str(w.damage, 20), type: str(w.type, 20),
  ability: str(w.ability, 24) || 'str', props: str(w.props, 120), range: str(w.range, 20),
  mastery: str(w.mastery, 24), base: str(w.base, 80), skin: str(w.skin, 80), look: str(w.look, 300), prof: w.prof !== false, bonus: int(w.bonus, -20, 20),
});
const cleanItem = i => ({
  id: okId(i.id), name: need(i.name, 'The item'), qty: int(i.qty, 1, 9999, 1), text: str(i.text, 400),
  potion: !!i.potion, dice: str(i.dice, 20), effect: i.effect === 'harm' ? 'harm' : i.effect === 'other' ? 'other' : 'heal',
  target: i.target ? targetOk(i.target) : '', value: int(i.value, -20, 20), worn: !!i.worn,
});
const cleanResource = r => { const max = int(r.max, 1, 99, 1); return { id: okId(r.id), name: need(r.name, 'The tracker'), max, used: int(r.used, 0, max), reset: ['short', 'long', 'turn'].includes(r.reset) ? r.reset : 'long' }; };

const cleanOption = o => ({ id: okId(o.id), name: need(o.name, 'The option'), cost: str(o.cost, 24) || 'action', text: str(o.text, 400) });
const cleanArmor = x => ({ id: okId(x.id), name: need(x.name, 'The armor'), base: int(x.base, 0, 40, 10), dex: ['two', 'none'].includes(x.dex) ? x.dex : 'all', plus: str(x.plus, 24) });
// What a character is wearing: an armor's id, a shield, and a bonus of their own.
const cleanWorn = x => ({ id: okId(x.id), shield: !!x.shield, bonus: int(x.bonus, -20, 40) });

const RULE_LISTS = {
  abilities: x => ({ id: okId(x.id), name: need(x.name, 'The ability') }),
  skills: x => ({ id: okId(x.id), name: need(x.name, 'The skill'), ability: str(x.ability, 24) }),
  actions: x => ({ id: okId(x.id), name: need(x.name, 'The action'), max: int(x.max, 1, 9, 1) }),
  mods: x => ({ id: okId(x.id), label: need(x.label, 'The modifier'), target: targetOk(x.target), value: int(x.value, -20, 20) }),
  texts: x => ({ id: okId(x.id), title: need(x.title, 'The rule'), text: str(x.text, 2000) }),
  weapons: cleanWeapon,
  armors: cleanArmor,
  masteries: x => ({ id: okId(x.id), name: need(x.name, 'The mastery'), text: str(x.text, 400) }),
};
const RULE_OPTIONS = { prof: ['standard', 'none'], monsterHealth: ['words', 'exact', 'hidden'], backgroundSkills: ['0', '1', '2', '3', '4', '5', '6'] };
export function cleanRules(r) {
  const out = structuredClone(STANDARD);
  if (!r || typeof r !== 'object') return out;
  for (const k in RULE_LISTS) if (Array.isArray(r[k])) { out[k] = []; for (const x of r[k].slice(0, 60)) if (x && typeof x === 'object') upsert(out[k], RULE_LISTS[k](x), 60); }
  for (const k in RULE_OPTIONS) if (RULE_OPTIONS[k].includes(r[k])) out[k] = r[k];
  return out;
}

export function newCharacter(rules, c = {}) {
  const x = { id: uid(), name: '', player: '', cls: '', level: 1, ac: 10, hp: 10, maxHp: 10, temp: 0, speed: 30, prof: null, initBonus: 0,
    abilities: {}, saves: {}, skills: {}, skillBonus: {}, weapons: [], items: [], resources: [], options: [], conditions: [], gold: 0, text: '', used: {} };
  for (const a of rules.abilities) x.abilities[a.id] = 10;
  patchChar(rules, x, c);
  if (!x.name) fail('Your character needs a name.');
  if (c.rolled) x.rolled = true;   // shown to the DM, who should have seen the dice
  for (const w of [].concat(c.weapons || []).slice(0, 30)) upsert(x.weapons, cleanWeapon(w), 30);
  for (const i of [].concat(c.items || []).slice(0, 200)) upsert(x.items, cleanItem(i), 200);
  for (const r of [].concat(c.resources || []).slice(0, 40)) upsert(x.resources, cleanResource(r), 40);
  for (const o of [].concat(c.options || []).slice(0, 40)) upsert(x.options, cleanOption(o), 40);
  return x;
}
function patchChar(rules, c, p) {
  if (p.name !== undefined) c.name = str(p.name, 40) || c.name;
  if (p.player !== undefined) c.player = str(p.player, 40);
  if (p.cls !== undefined) c.cls = str(p.cls, 40);
  if (p.training !== undefined) c.training = str(p.training, 600);
  if (p.text !== undefined) c.text = str(p.text, 6000);
  if (p.level !== undefined) c.level = int(p.level, 1, 30, 1);
  if (p.ac !== undefined) c.ac = int(p.ac, 0, 60, 10);
  // No armor set means a fixed number, which characters made before this also use.
  if (p.armor !== undefined) c.armor = p.armor && typeof p.armor === 'object' ? cleanWorn(p.armor) : null;
  if (p.maxHp !== undefined) { c.maxHp = int(p.maxHp, 1, 9999, 1); c.hp = Math.min(c.hp, c.maxHp); }
  if (p.hp !== undefined) c.hp = int(p.hp, 0, c.maxHp);
  if (p.temp !== undefined) c.temp = int(p.temp, 0, 999);
  if (p.speed !== undefined) c.speed = int(p.speed, 0, 999, 30);
  if (p.gold !== undefined) c.gold = int(p.gold, 0, 1e9);
  if (p.initBonus !== undefined) c.initBonus = int(p.initBonus, -20, 20);
  if (p.prof !== undefined) c.prof = p.prof === null || p.prof === '' ? null : int(p.prof, 0, 20);
  if (Array.isArray(p.conditions)) c.conditions = [...new Set(p.conditions.map(x => str(x, 30)).filter(Boolean))].slice(0, 20);
  const merge = (key, ids, f) => { if (p[key] && typeof p[key] === 'object') for (const { id } of ids) if (own(p[key], id)) c[key][id] = f(p[key][id]); };
  merge('abilities', rules.abilities, v => int(v, 1, 40, 10));
  merge('saves', rules.abilities, v => !!v);
  merge('skills', rules.skills, v => ([0, 0.5, 1, 2].includes(v) ? v : 0));
  merge('skillBonus', rules.skills, v => int(v, -20, 20));
}

/* ---------- the maths ---------- */
export const abilityMod = (c, a) => Math.floor(((c.abilities?.[a] ?? 10) - 10) / 2);
export const profBonus = (rules, c) => (rules.prof === 'none' ? 0 : c.prof ?? 2 + Math.floor((c.level - 1) / 4));
const abName = (rules, id) => rules.abilities.find(a => a.id === id)?.name || 'Ability';
function extras(rules, c, targets) {
  const out = [];
  for (const m of rules.mods) if (targets.includes(m.target)) out.push([m.label, m.value]);
  for (const i of c.items) if (i.worn && i.value && targets.includes(i.target)) out.push([i.name, i.value]);
  return out;
}
export function weaponAbility(rules, c, w) {
  if (w.ability === 'finesse') return abilityMod(c, 'dex') >= abilityMod(c, 'str') ? 'dex' : 'str';
  return w.ability;
}
// What to add to the d20, and why: {label, total, parts:[[why, number]]}
export function rollFor(rules, c, kind, key) {
  const pb = profBonus(rules, c); let label = 'Roll', parts = [];
  const ab = a => parts.push([abName(rules, a), abilityMod(c, a)]);
  if (kind === 'skill') {
    const s = rules.skills.find(x => x.id === key); if (!s) return null;
    label = s.name; ab(s.ability);
    const m = c.skills[key] || 0;
    if (m) parts.push([m === 2 ? 'Expertise' : m === 0.5 ? 'Half proficiency' : 'Proficiency', Math.floor(pb * m)]);
    if (c.skillBonus[key]) parts.push(['Bonus', c.skillBonus[key]]);
    parts.push(...extras(rules, c, ['all', 'check', 'check:' + s.ability, 'skill:' + key]));
  } else if (kind === 'check' || kind === 'save') {
    if (!rules.abilities.some(a => a.id === key)) return null;
    label = abName(rules, key) + (kind === 'save' ? ' save' : ' check'); ab(key);
    if (kind === 'save' && c.saves[key]) parts.push(['Proficiency', pb]);
    parts.push(...extras(rules, c, ['all', kind, kind + ':' + key]));
  } else if (kind === 'initiative') {
    label = 'Initiative'; ab('dex'); if (c.initBonus) parts.push(['Bonus', c.initBonus]);
    parts.push(...extras(rules, c, ['all', 'check', 'check:dex', 'initiative']));
  } else if (kind === 'attack') {
    const w = c.weapons.find(x => x.id === key); if (!w) return null;
    label = w.name + ' attack'; ab(weaponAbility(rules, c, w));
    if (w.prof) parts.push(['Proficiency', pb]);
    if (w.bonus) parts.push(['Weapon', w.bonus]);
    parts.push(...extras(rules, c, ['all', 'attack']));
  } else if (kind === 'custom') label = str(key, 60) || 'Roll';
  else return null;
  return { label, total: parts.reduce((n, p) => n + p[1], 0), parts };
}
export function damageFor(rules, c, w) {
  const n = abilityMod(c, weaponAbility(rules, c, w)) + w.bonus + extras(rules, c, ['damage']).reduce((a, p) => a + p[1], 0);
  return `${w.damage}${n ? (n < 0 ? ' − ' : ' + ') + Math.abs(n) : ''}`;
}
export function masteryFor(rules, c, w) {
  if (!w.prof || !w.mastery) return null;
  const m = [...rules.masteries, ...MASTERIES].find(x => x.id === w.mastery); if (!m) return null;
  const mod = abilityMod(c, weaponAbility(rules, c, w));
  return { name: m.name, text: m.text.replaceAll('{mod}', Math.max(0, mod)).replaceAll('{dc}', 8 + mod + profBonus(rules, c)) };
}
export const armorList = rules => [...ARMORS, ...(rules.armors || [])];
// Armor class and why: {total, parts:[[why, number]]}. It follows Dexterity, armor, worn items and party-wide rules.
export function armorFor(rules, c) {
  const parts = [], w = c.armor;
  if (!w) parts.push(['Set by hand', c.ac]);
  else {
    const a = armorList(rules).find(x => x.id === w.id) || ARMORS[0], dex = abilityMod(c, 'dex');
    parts.push([a.name, a.base]);
    if (a.dex !== 'none') parts.push(['Dexterity', a.dex === 'two' ? Math.min(2, dex) : dex]);
    if (a.plus && rules.abilities.some(x => x.id === a.plus)) parts.push([abName(rules, a.plus), abilityMod(c, a.plus)]);
    if (w.shield && !a.noShield) parts.push(['Shield', SHIELD]);
    if (w.bonus) parts.push(['Extra', w.bonus]);
  }
  parts.push(...extras(rules, c, ['ac']));
  return { total: parts.reduce((n, p) => n + p[1], 0), parts };
}
export const armorClass = (rules, c) => armorFor(rules, c).total;
export function healthWord(hp, max) { const r = hp / max; return hp <= 0 ? 'Down' : r >= 1 ? 'Unhurt' : r > 0.5 ? 'Hurt' : r > 0.2 ? 'Bloodied' : 'Nearly dead'; }

/* ---------- the table ---------- */
export function newTable({ name, kind, code, rules }) {
  return { v: 1, code, name: str(name, 60) || 'New game', kind: kind === 'oneshot' ? 'oneshot' : 'campaign', createdAt: Date.now(),
    rules: cleanRules(rules), chars: {}, monsters: {}, combat: { phase: 'off', round: 0, turn: null, entries: [] },
    prompts: [], notes: [], sessions: [], feed: [] };
}
const tell = (t, charId, text, from = 'dm', kind = 'note') => { t.notes.push({ id: uid(), charId, text, from, kind, at: Date.now(), read: false }); if (t.notes.length > 400) t.notes.splice(0, t.notes.length - 400); };
const log = (t, x) => { t.feed.push({ id: uid(), at: Date.now(), ...x }); if (t.feed.length > 80) t.feed.shift(); };
const heal = (c, n) => { if (n >= 0) c.hp = Math.min(c.maxHp, c.hp + n); else { let d = -n; const s = Math.min(c.temp, d); c.temp -= s; d -= s; c.hp = Math.max(0, c.hp - d); } };
const spend = (t, c, id) => {
  const a = t.rules.actions.find(x => x.id === id); if (!a || t.combat.phase !== 'on') return;
  const n = c.used[id] || 0; if (n >= a.max) fail(`You've already used your ${a.name.toLowerCase()}.`); c.used[id] = n + 1;
};
function sortOrder(t) {
  const dex = e => (e.type === 'char' ? t.chars[e.id]?.abilities.dex ?? 10 : 10 + 2 * (t.monsters[e.id]?.init ?? 0));
  t.combat.entries.sort((a, b) => (b.init ?? -99) - (a.init ?? -99) || dex(b) - dex(a));
}
function startTurn(t, id) { t.combat.turn = id; const c = own(t.chars, id) && t.chars[id]; if (c) { c.used = {}; for (const r of c.resources) if (r.reset === 'turn') r.used = 0; } }
function step(t, dir) {
  const { entries } = t.combat; if (!entries.length) return;
  let i = entries.findIndex(e => e.id === t.combat.turn);
  for (let n = 0; n < entries.length; n++) {
    i += dir;
    if (i >= entries.length) { i = 0; t.combat.round++; }
    if (i < 0) { if (t.combat.round <= 1) return; i = entries.length - 1; t.combat.round--; }
    const e = entries[i];
    if (e.type === 'mon' && t.monsters[e.id].hp <= 0) continue;
    // Going back is a correction, so it leaves used actions alone.
    if (dir > 0) startTurn(t, e.id); else t.combat.turn = e.id;
    return;
  }
}
function leaveOrder(t, id) {
  const c = t.combat; if (!c.entries.some(e => e.id === id)) return;
  if (c.phase === 'on' && c.turn === id) { if (c.entries.length > 1) step(t, 1); if (c.turn === id) c.turn = null; }
  c.entries = c.entries.filter(e => e.id !== id);
  if (c.turn === null && c.phase === 'on' && c.entries.length) startTurn(t, c.entries[0].id);
}
function ask(t, charId, p) {
  t.prompts.push({ id: uid(), charId, kind: p.kind, key: p.key, label: p.label, adv: ['adv', 'dis'].includes(p.adv) ? p.adv : '', dc: p.dc ?? null, at: Date.now(), status: 'open', die: null, total: null });
  while (t.prompts.length > 120) t.prompts.shift();
}
const d20 = () => 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 20);

const DM = {
  'table.update': (t, a) => { if (a.name !== undefined) t.name = str(a.name, 60) || t.name; if (a.kind) t.kind = a.kind === 'oneshot' ? 'oneshot' : 'campaign'; },
  'char.create': (t, a) => { addChar(t, a.char || {}); },
  'char.remove': (t, a) => { const c = charOf(t, a.charId); leaveOrder(t, c.id); delete t.chars[c.id]; t.prompts = t.prompts.filter(p => p.charId !== c.id); t.notes = t.notes.filter(n => n.charId !== c.id); for (const m of Object.values(t.monsters)) delete m.dist[c.id]; },
  'char.release': (t, a) => { charOf(t, a.charId); },
  'item.give': (t, a) => { const c = charOf(t, a.charId), i = cleanItem({ ...a.item, id: null }); upsert(c.items, i, 200); tell(t, c.id, `You received ${i.name}${i.qty > 1 ? ' ×' + i.qty : ''}.`, 'dm', 'item'); },
  'item.take': (t, a) => { const c = charOf(t, a.charId), i = c.items.find(x => x.id === a.itemId) || fail('That item is already gone.'); const n = int(a.qty, 1, i.qty, i.qty); i.qty -= n; if (i.qty <= 0) c.items = c.items.filter(x => x !== i); tell(t, c.id, `You lost ${i.name}${n > 1 ? ' ×' + n : ''}.`, 'dm', 'item'); },
  'monster.add': (t, a) => {
    const count = int(a.count, 1, 20, 1), base = need(a.name, 'The monster');
    if (Object.keys(t.monsters).length + count > 60) fail('That is more monsters than one fight can hold (60).');
    const taken = Object.values(t.monsters).map(m => m.name); let k = 1;
    for (let n = 0; n < count; n++) {
      let name = base; if (count > 1 || taken.includes(base)) { while (taken.includes(`${base} ${k}`)) k++; name = `${base} ${k}`; } taken.push(name);
      const maxHp = int(a.hp, 1, 9999, 10), id = uid();
      t.monsters[id] = { id, name, hp: maxHp, maxHp, ac: int(a.ac, 0, 60, 10), init: int(a.init, -20, 30), hidden: !!a.hidden, conditions: [], dist: {}, text: str(a.text, 1000), at: Date.now() + n };
      if (t.combat.phase !== 'off') { t.combat.entries.push({ id, type: 'mon', init: d20() + t.monsters[id].init }); sortOrder(t); if (t.combat.phase === 'on' && !t.combat.turn) startTurn(t, t.combat.entries[0].id); }
    }
  },
  'monster.update': (t, a) => {
    const m = monOf(t, a.id);
    if (a.name !== undefined) m.name = str(a.name) || m.name;
    if (a.maxHp !== undefined) { m.maxHp = int(a.maxHp, 1, 9999, 1); m.hp = Math.min(m.hp, m.maxHp); }
    if (a.ac !== undefined) m.ac = int(a.ac, 0, 60, 10);
    if (a.init !== undefined) m.init = int(a.init, -20, 30);
    if (a.hidden !== undefined) m.hidden = !!a.hidden;
    if (a.text !== undefined) m.text = str(a.text, 1000);
    if (Array.isArray(a.conditions)) m.conditions = a.conditions.map(x => str(x, 30)).filter(Boolean).slice(0, 20);
  },
  'monster.hp': (t, a) => { const m = monOf(t, a.id); m.hp = int(m.hp + int(a.delta, -9999, 9999), 0, m.maxHp); },
  'monster.remove': (t, a) => { const m = monOf(t, a.id); leaveOrder(t, m.id); delete t.monsters[m.id]; },
  'monster.clearDead': t => { for (const m of Object.values(t.monsters)) if (m.hp <= 0) { leaveOrder(t, m.id); delete t.monsters[m.id]; } },
  'combat.start': t => {
    if (t.combat.phase !== 'off') fail('A fight is already under way.');
    t.combat = { phase: 'init', round: 0, turn: null, entries: [
      ...Object.values(t.chars).map(c => ({ id: c.id, type: 'char', init: null })),
      ...Object.values(t.monsters).filter(m => m.hp > 0).map(m => ({ id: m.id, type: 'mon', init: d20() + m.init }))] };
    for (const c of Object.values(t.chars)) { c.used = {}; ask(t, c.id, { kind: 'initiative', key: '', label: 'Initiative' }); }
    sortOrder(t);
  },
  'combat.begin': t => { if (t.combat.phase !== 'init') fail('Call for initiative first.'); if (!t.combat.entries.length) fail('Nobody is in this fight yet.'); sortOrder(t); t.combat.phase = 'on'; t.combat.round = 1; dropInitPrompts(t); startTurn(t, t.combat.entries[0].id); },
  'combat.next': t => { if (t.combat.phase === 'on') step(t, 1); },
  'combat.prev': t => { if (t.combat.phase === 'on') step(t, -1); },
  'combat.end': t => { t.combat = { phase: 'off', round: 0, turn: null, entries: [] }; dropInitPrompts(t); for (const c of Object.values(t.chars)) c.used = {}; },
  'combat.setInit': (t, a) => { const e = t.combat.entries.find(x => x.id === a.id) || fail('They are not in this fight.'); e.init = int(a.init, -20, 99); if (e.type === 'char') dropInitPrompts(t, e.id); sortOrder(t); },
  'combat.join': (t, a) => { if (t.combat.phase === 'off') fail('No fight is under way.'); const c = charOf(t, a.charId); if (!t.combat.entries.some(e => e.id === c.id)) { t.combat.entries.push({ id: c.id, type: 'char', init: null }); ask(t, c.id, { kind: 'initiative', key: '', label: 'Initiative' }); sortOrder(t); } },
  'combat.leave': (t, a) => { leaveOrder(t, a.id); if (own(t.chars, a.id)) dropInitPrompts(t, a.id); },
  'prompt.send': (t, a) => {
    const ids = many(t, a.charIds), dc = a.dc === '' || a.dc == null ? null : int(a.dc, 1, 99);
    if (!['skill', 'check', 'save', 'custom'].includes(a.kind)) fail('Pick a roll to ask for.');
    for (const id of ids) { const r = rollFor(t.rules, t.chars[id], a.kind, a.key) || fail('Pick a roll to ask for.'); ask(t, id, { kind: a.kind, key: a.kind === 'custom' ? r.label : a.key, label: r.label, adv: a.adv, dc }); }
  },
  'prompt.cancel': (t, a) => { t.prompts = t.prompts.filter(p => p.id !== a.id || p.status !== 'open'); },
  'feed.apply': (t, a) => { const f = t.feed.find(x => x.id === a.id); if (!f || f.done || f.amount == null) fail('That is already dealt with.'); const m = monOf(t, f.monId); m.hp = Math.max(0, m.hp - f.amount); f.done = true; },
  'feed.clear': t => { t.feed = []; t.prompts = t.prompts.filter(p => p.status === 'open'); },
  'note.send': (t, a) => { const text = str(a.text, 1000) || fail('Write the note first.'); for (const id of many(t, a.charIds)) tell(t, id, text); },
  'note.seen': (t, a) => { for (const n of t.notes) if (n.id === a.id) n.read = true; },
  'rest': (t, a) => { for (const c of Object.values(t.chars)) { for (const r of c.resources) if (a.type === 'long' || r.reset !== 'long') r.used = 0; if (a.type === 'long') { c.hp = c.maxHp; c.temp = 0; } tell(t, c.id, a.type === 'long' ? 'Long rest: your hit points and trackers are restored.' : 'Short rest: your short-rest trackers are restored.', 'dm', 'item'); } },
  'session.save': (t, a) => {
    let s = a.id && t.sessions.find(x => x.id === a.id);
    if (!s) { if (t.sessions.length >= 300) fail('This game has reached 300 sessions.'); s = { id: okId(a.id), title: '', date: '', text: '', shared: false, audio: [], at: Date.now() }; t.sessions.push(s); }
    if (a.title !== undefined) s.title = str(a.title, 100); if (a.date !== undefined) s.date = str(a.date, 10);
    if (a.text !== undefined) s.text = str(a.text, 20000); if (a.shared !== undefined) s.shared = !!a.shared;
  },
  'session.remove': (t, a) => { t.sessions = t.sessions.filter(s => s.id !== a.id); },
  'session.addAudio': (t, a) => { const s = t.sessions.find(x => x.id === a.id) || fail('That session was deleted.'); s.audio.push({ id: okId(a.audio?.id), sec: int(a.audio?.sec, 0, 1e5) }); },
  'session.dropAudio': (t, a) => { const s = t.sessions.find(x => x.id === a.id); if (s) s.audio = s.audio.filter(x => x.id !== a.audioId); },
  'rules.set': (t, a) => { if (!own(RULE_LISTS, a.list)) fail('Unknown rule.'); const x = RULE_LISTS[a.list](a.entry || {}); upsert(t.rules[a.list] ||= [], x, 60); if (a.list === 'abilities') for (const c of Object.values(t.chars)) c.abilities[x.id] ??= 10; },
  'rules.remove': (t, a) => { if (!own(RULE_LISTS, a.list)) fail('Unknown rule.'); if (a.list === 'abilities' && ['str', 'dex', 'con'].includes(a.id)) fail('Attacks and initiative need that ability. Rename it instead.'); t.rules[a.list] = (t.rules[a.list] || []).filter(x => x.id !== a.id); },
  'rules.option': (t, a) => { if (!own(RULE_OPTIONS, a.key) || !RULE_OPTIONS[a.key].includes(a.value)) fail('Unknown option.'); t.rules[a.key] = a.value; },
  'rules.load': (t, a) => { t.rules = cleanRules(a.rules); for (const c of Object.values(t.chars)) for (const x of t.rules.abilities) c.abilities[x.id] ??= 10; },
};
// Players act on their own character; the DM can do the same for anyone by passing charId.
const PLAYER = {
  'char.update': (t, a, c) => patchChar(t.rules, c, a.patch || {}),
  'hp.change': (t, a, c) => heal(c, int(a.delta, -9999, 9999)),
  'weapon.set': (t, a, c) => upsert(c.weapons, cleanWeapon(a.weapon || {}), 30),
  'weapon.remove': (t, a, c) => { c.weapons = c.weapons.filter(w => w.id !== a.id); },
  'item.set': (t, a, c) => upsert(c.items, cleanItem(a.item || {}), 200),
  'item.remove': (t, a, c) => { c.items = c.items.filter(i => i.id !== a.id); },
  'item.use': (t, a, c) => {
    const i = c.items.find(x => x.id === a.id && x.potion) || fail('That potion is gone.');
    const how = a.how === 'throw' ? 'throw' : 'drink', amount = a.amount === '' || a.amount == null ? null : int(a.amount, 0, 999);
    const mon = how === 'throw' && own(t.monsters, a.target) ? t.monsters[a.target] : null;
    const pal = how === 'drink' ? c : own(t.chars, a.target) ? t.chars[a.target] : null;
    if (how === 'throw' && !mon && !pal) fail('Pick who you are throwing it at.');
    spend(t, c, POTION_COST[how]);
    if (--i.qty <= 0) c.items = c.items.filter(x => x !== i);
    const what = amount == null ? '' : i.effect === 'heal' ? `, healing ${amount}` : i.effect === 'harm' ? `, ${amount} damage` : '';
    if (pal && amount != null && i.effect !== 'other') heal(pal, i.effect === 'heal' ? amount : -amount);
    if (pal && pal !== c) tell(t, pal.id, `${c.name} threw ${i.name} at you${what}.`, 'dm', 'item');
    if (mon && amount != null && i.effect === 'heal') mon.hp = Math.min(mon.maxHp, mon.hp + amount);
    log(t, { charId: c.id, text: how === 'drink' ? `drank ${i.name}${what}` : `threw ${i.name} at ${(mon || pal).name}${what}`, ...(mon && amount && i.effect === 'harm' ? { monId: mon.id, amount } : {}) });
  },
  'resource.set': (t, a, c) => upsert(c.resources, cleanResource(a.resource || {}), 40),
  'resource.remove': (t, a, c) => { c.resources = c.resources.filter(r => r.id !== a.id); },
  'option.set': (t, a, c) => upsert(c.options ||= [], cleanOption(a.option || {}), 40),
  'option.remove': (t, a, c) => { c.options = (c.options || []).filter(o => o.id !== a.id); },
  'move.spend': (t, a, c) => { c.used.feet = int((c.used.feet || 0) + int(a.feet, -500, 500), 0, c.speed * (1 + (c.used.dash || 0))); },
  // Dashing costs an action, or a bonus action for those who can.
  'move.dash': (t, a, c) => { spend(t, c, a.cost === 'bonus' ? 'bonus' : 'action'); c.used.dash = int((c.used.dash || 0) + 1, 0, 9); },
  'action.set': (t, a, c) => { const x = t.rules.actions.find(y => y.id === a.id) || fail('Unknown action.'); c.used[x.id] = int(a.used, 0, x.max); },
  'distance.set': (t, a, c) => { const m = monOf(t, a.monId); if (a.feet === '' || a.feet == null) delete m.dist[c.id]; else m.dist[c.id] = int(a.feet, 0, 5000); },
  'prompt.answer': (t, a, c) => {
    const p = t.prompts.find(x => x.id === a.id && x.charId === c.id && x.status === 'open') || fail('The DM has taken back that roll.');
    const die = int(a.die, 1, 20, 0) || fail('Enter the number on your d20.');
    const r = rollFor(t.rules, c, p.kind, p.key) || { total: 0 };
    p.die = die; p.total = die + r.total; p.status = 'done'; p.at = Date.now();
    if (p.kind === 'initiative') { const e = t.combat.entries.find(x => x.id === c.id); if (e) { e.init = p.total; sortOrder(t); } }
  },
  'attack.report': (t, a, c) => {
    const r = rollFor(t.rules, c, 'attack', a.weaponId) || fail('That weapon is gone.'), w = c.weapons.find(x => x.id === a.weaponId);
    const m = own(t.monsters, a.monId) ? t.monsters[a.monId] : null;
    if (a.step === 'damage') { if (!m) fail('Pick a target first.'); const amount = int(a.amount, 0, 999); log(t, { charId: c.id, text: `dealt ${amount} ${w.type} damage to ${m.name} with ${w.name}`, monId: m.id, amount }); return; }
    const die = int(a.die, 1, 20, 0) || fail('Enter the number on your d20.'), total = die + r.total;
    log(t, { charId: c.id, text: `rolled ${total} to hit${m ? ' ' + m.name : ''} with ${w.name}`, die, ...(m ? { ac: m.ac, hit: die === 20 || (die !== 1 && total >= m.ac) } : {}) });
  },
  'note.reply': (t, a, c) => tell(t, c.id, str(a.text, 1000) || fail('Write the note first.'), 'player'),
  'note.read': (t, a, c) => { for (const n of t.notes) if (n.charId === c.id && n.from === 'dm' && Array.isArray(a.ids) && a.ids.includes(n.id)) n.read = true; },
  'turn.end': (t, a, c) => { if (t.combat.turn !== c.id) fail("It isn't your turn."); step(t, 1); },
};
function dropInitPrompts(t, id) { t.prompts = t.prompts.filter(p => p.kind !== 'initiative' || p.status !== 'open' || (id && p.charId !== id)); }
const charOf = (t, id) => (own(t.chars, id) ? t.chars[id] : fail('That character is no longer in this game.'));
const monOf = (t, id) => (own(t.monsters, id) ? t.monsters[id] : fail('That monster is gone.'));
const many = (t, ids) => { const out = [...new Set(Array.isArray(ids) ? ids : [])].filter(id => own(t.chars, id)); return out.length ? out : fail('Pick at least one player.'); };
export function addChar(t, char) {
  if (Object.keys(t.chars).length >= 20) fail('This game already has 20 characters.');
  const c = newCharacter(t.rules, char); t.chars[c.id] = c;
  if (t.combat.phase !== 'off') DM['combat.join'](t, { charId: c.id });
  return c;
}

// Works on a copy, so a refused change leaves the game as it was.
export function apply(table, who, op, args) {
  const t = structuredClone(table), a = args && typeof args === 'object' ? args : {};
  if (own(PLAYER, op)) {
    const c = charOf(t, who.role === 'dm' ? a.charId : who.charId);
    // A player can't use a monster they can't see, even by guessing its id.
    if (who.role !== 'dm') for (const k of ['monId', 'target']) if (own(t.monsters, a[k]) && t.monsters[a[k]].hidden) fail('That monster is gone.');
    PLAYER[op](t, a, c);
  } else if (who.role === 'dm' && own(DM, op)) DM[op](t, a);
  else fail('Only the DM can do that.');
  return t;
}

// What one person may see. Anything secret is left out here, before it leaves the DM's device.
export function viewFor(t, who, online = []) {
  if (who.role === 'dm') return { ...t, role: 'dm', online };
  const me = t.chars[who.charId]; if (!me) return null;
  const seen = Object.values(t.monsters).filter(m => !m.hidden), how = t.rules.monsterHealth;
  return {
    role: 'player', me: me.id, code: t.code, name: t.name, kind: t.kind, rules: t.rules, online,
    chars: Object.fromEntries(Object.values(t.chars).map(c => [c.id, c.id === me.id ? c : { id: c.id, name: c.name, player: c.player, cls: c.cls, level: c.level, hp: c.hp, maxHp: c.maxHp, conditions: c.conditions }])),
    monsters: Object.fromEntries(seen.map(m => [m.id, { id: m.id, name: m.name, conditions: m.conditions, feet: m.dist[me.id] ?? null, at: m.at, down: m.hp <= 0,
      health: how === 'exact' ? `${m.hp} of ${m.maxHp} HP` : how === 'words' || m.hp <= 0 ? healthWord(m.hp, m.maxHp) : '' }])),
    combat: { ...t.combat, turn: t.combat.turn && t.monsters[t.combat.turn]?.hidden ? 'hidden' : t.combat.turn, entries: t.combat.entries.filter(e => e.type === 'char' || !t.monsters[e.id].hidden).map(e => ({ id: e.id, type: e.type, init: e.type === 'char' ? e.init : null })) },
    prompts: t.prompts.filter(p => p.charId === me.id).slice(-12).map(({ dc, ...p }) => p),
    notes: t.notes.filter(n => n.charId === me.id).slice(-40), sessions: sharedSessions(t),
  };
}
// Old summaries go by title only, so a long campaign doesn't slow every update. Players open them on request.
function sharedSessions(t) {
  let room = 8000;
  return t.sessions.filter(s => s.shared).reverse().map(({ id, title, date, text }) => { room -= text.length; return { id, title, date, text: room >= 0 ? text : null }; });
}
export { CONDITIONS };
