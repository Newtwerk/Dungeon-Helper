import test from 'node:test';
import assert from 'node:assert/strict';
import { newTable, addChar, apply, viewFor, rollFor, masteryFor, damageFor, cleanRules, armorClass, armorFor } from '../engine.js';
import { WEAPONS, STANDARD, MASTERIES } from '../rules.js';
import { optionsFor, feetLeft } from '../options.js';
import { SKINS, dress, reachOf, findSkins } from '../skins.js';
import { CLASSES, BACKGROUNDS, knowsWeapon, trainingOf } from '../classes.js';
import { spent, suggest, advice } from '../points.js';

const dm = { role: 'dm' }, wpn = n => WEAPONS.find(w => w.name === n);
function setup() {
  let t = newTable({ name: 'T', code: 'ABCD2345' });
  const j = addChar(t, { name: 'Jake', level: 5, hp: 30, maxHp: 30, abilities: { wis: 16, dex: 14, str: 18 }, skills: { perception: 1 }, saves: { dex: true }, weapons: [wpn('Maul'), wpn('Greatsword'), wpn('Dagger')],
    items: [{ name: 'Healing', potion: true, dice: '2d4+2', qty: 3 }, { name: 'Fire', potion: true, effect: 'harm', qty: 1 }] }).id;
  const m = addChar(t, { name: 'Mia', maxHp: 20, hp: 5 }).id;
  t = apply(t, dm, 'monster.add', { name: 'Goblin', hp: 7, ac: 13, count: 2 });
  t = apply(t, dm, 'monster.add', { name: 'Lich', hp: 99, ac: 17, hidden: true });
  return { t, j, m, J: { role: 'player', charId: j }, M: { role: 'player', charId: m }, mon: Object.values(t.monsters) };
}
const fight = s => { let t = apply(s.t, dm, 'combat.start'); for (const [id, n] of [[s.j, 30], [s.mon[0].id, 25], [s.m, 20], [s.mon[1].id, 15], [s.mon[2].id, 10]]) t = apply(t, dm, 'combat.setInit', { id, init: n }); return apply(t, dm, 'combat.begin'); };

test('perception prompt shows +6 and adds the die', () => {
  let { t, j, J } = setup();
  assert.equal(rollFor(t.rules, t.chars[j], 'skill', 'perception').total, 6);
  t = apply(t, dm, 'prompt.send', { charIds: [j], kind: 'skill', key: 'perception', dc: 15 });
  const p = viewFor(t, J).prompts[0]; assert.equal('dc' in p, false);
  t = apply(t, J, 'prompt.answer', { id: p.id, die: 11 }); assert.equal(t.prompts[0].total, 17);
  assert.throws(() => apply(t, J, 'prompt.answer', { id: p.id, die: 20 }));
});
test('rule-wide and worn-item bonuses join the total; unworn ones do not', () => {
  let { t, j, J } = setup();
  t = apply(t, dm, 'rules.set', { list: 'mods', entry: { label: 'Curse', target: 'check', value: -2 } });
  t = apply(t, J, 'item.set', { item: { name: 'Eyes', target: 'skill:perception', value: 1, worn: true } });
  t = apply(t, J, 'item.set', { item: { name: 'Bagged', target: 'all', value: 5 } });
  assert.equal(rollFor(t.rules, t.chars[j], 'skill', 'perception').total, 5);
});
test('mastery needs proficiency and carries the right numbers', () => {
  const { t, j } = setup(), c = t.chars[j], [maul, gs] = c.weapons;
  assert.match(masteryFor(t.rules, c, maul).text, /DC 15 /); assert.match(masteryFor(t.rules, c, gs).text, /takes 4 damage/);
  assert.equal(masteryFor(t.rules, c, { ...maul, prof: false }), null); assert.equal(damageFor(t.rules, c, maul), '2d6 + 4');
});
test('potions: bonus action to drink, action to throw, and throwing still works', () => {
  const s = setup(); let t = fight(s); const heal = () => t.chars[s.j].items.find(i => i.name === 'Healing'), fire = t.chars[s.j].items.find(i => i.name === 'Fire');
  t = apply(t, s.J, 'hp.change', { delta: -20 });
  t = apply(t, s.J, 'item.use', { id: heal().id, how: 'drink', amount: 7 });
  assert.equal(t.chars[s.j].hp, 17); assert.equal(t.chars[s.j].used.bonus, 1); assert.equal(heal().qty, 2);
  assert.throws(() => apply(t, s.J, 'item.use', { id: heal().id, how: 'drink', amount: 7 }), /bonus action/); assert.equal(heal().qty, 2);
  t = apply(t, s.J, 'item.use', { id: heal().id, how: 'throw', target: s.m, amount: 6 });
  assert.equal(t.chars[s.m].hp, 11); assert.equal(t.chars[s.j].used.action, 1);
  assert.throws(() => apply(t, s.J, 'item.use', { id: fire.id, how: 'throw', target: s.mon[0].id, amount: 5 }), /action/);
  t = apply(t, dm, 'combat.end'); t = apply(t, s.J, 'item.use', { id: fire.id, how: 'throw', target: s.mon[0].id, amount: 5 });
  t = apply(t, dm, 'feed.apply', { id: t.feed.at(-1).id }); assert.equal(t.monsters[s.mon[0].id].hp, 2);
  assert.throws(() => apply(t, dm, 'feed.apply', { id: t.feed.at(-1).id }));
});
test('turns skip the dead, reset actions, wrap rounds, and survive removals', () => {
  const s = setup(); let t = fight(s); assert.equal(t.combat.turn, s.j);
  assert.throws(() => apply(t, s.M, 'turn.end'));
  t = apply(t, s.J, 'action.set', { id: 'action', used: 1 });
  t = apply(t, dm, 'monster.hp', { id: s.mon[0].id, delta: -99 });
  t = apply(t, s.J, 'turn.end'); assert.equal(t.combat.turn, s.m);
  t = apply(t, dm, 'char.remove', { charId: s.m }); assert.equal(t.combat.turn, s.mon[1].id);
  t = apply(t, dm, 'combat.next'); assert.equal(viewFor(t, s.J).combat.turn, 'hidden');
  t = apply(t, dm, 'combat.next'); assert.equal(t.combat.turn, s.j); assert.equal(t.combat.round, 2); assert.deepEqual(t.chars[s.j].used, {});
  for (const m of s.mon) t = apply(t, dm, 'monster.remove', { id: m.id }); assert.equal(t.combat.turn, s.j);
});
test('players never receive secrets', () => {
  let { t, j, m, J, M, mon } = setup();
  t = apply(t, dm, 'note.send', { charIds: [j], text: 'the butler did it' }); t = apply(t, dm, 'monster.update', { id: mon[0].id, text: 'weak to fire' });
  t = apply(t, dm, 'session.save', { title: 'secret plans' }); t = apply(t, dm, 'combat.start');
  const s = JSON.stringify(viewFor(t, M));
  for (const x of ['butler', 'Lich', mon[2].id, 'weak to fire', 'secret plans', 'maxHp":7', '2d4+2']) assert.equal(s.includes(x), false, x);
  assert.match(JSON.stringify(viewFor(t, J)), /butler/);
  assert.throws(() => apply(t, J, 'distance.set', { monId: mon[2].id, feet: 5 }));
});
test('players cannot use DM changes or touch each other', () => {
  const { t, j, m, J } = setup();
  for (const op of ['monster.hp', 'item.give', 'prompt.send', 'rules.set', 'combat.next', 'char.remove', 'constructor', '__proto__', 'toString']) assert.throws(() => apply(t, J, op, { charId: m }));
  assert.equal(apply(t, J, 'hp.change', { charId: m, delta: -3 }).chars[m].hp, 5);
  assert.throws(() => apply(t, dm, 'hp.change', { charId: '__proto__', delta: 1 }));
});
test('a one-shot changes its rules without touching the standard ones', () => {
  let { t, j } = setup();
  t = apply(t, dm, 'rules.set', { list: 'abilities', entry: { name: 'Sanity' } }); const id = t.rules.abilities.at(-1).id;
  t = apply(t, dm, 'rules.set', { list: 'skills', entry: { name: 'Resist Dread', ability: id } });
  assert.equal(rollFor(t.rules, t.chars[j], 'skill', t.rules.skills.at(-1).id).total, 0);
  assert.equal(newTable({ rules: t.rules }).rules.skills.at(-1).name, 'Resist Dread'); assert.equal(newTable({}).rules.abilities.length, 6);
  assert.doesNotThrow(() => cleanRules({ skills: [null, 5], mods: 'x' }));
});
test('taking and giving items', () => {
  let { t, j } = setup(); const i = t.chars[j].items[0];
  t = apply(t, dm, 'item.take', { charId: j, itemId: i.id, qty: 1 }); assert.equal(t.chars[j].items[0].qty, 2);
  t = apply(t, dm, 'item.take', { charId: j, itemId: i.id }); assert.equal(t.chars[j].items.length, 1);
  t = apply(t, dm, 'item.give', { charId: j, item: { name: 'Rope' } }); assert.equal(t.notes.at(-1).text, 'You received Rope.');
});
test('point buy: suggestions spend exactly 27, and advice only offers buys that help', () => {
  for (const [cls, { builds }] of Object.entries(CLASSES)) for (const [, o] of builds) { const x = suggest(o.split(' ')); assert.equal(Object.keys(x).length, 6, cls); assert.equal(spent(Object.values(x)), 27, cls); }
  const s = { str: 8, dex: 15, con: 13 }, order = ['dex', 'con', 'str'];
  assert.deepEqual(advice({ scores: s, bonus: {}, order, left: 2 }), { id: 'con', up: 14, cost: 2, mod: 2 });
  assert.deepEqual(advice({ scores: s, bonus: { con: 1 }, order, left: 1 }), { left: 1 });
});
test('a rolled character is marked for the DM', () => {
  const t = newTable({}); assert.equal(addChar(t, { name: 'A', rolled: true }).rolled, true); assert.equal('rolled' in addChar(t, { name: 'B' }), false);
});
test('class data names real skills, saves and weapons', () => {
  const skills = STANDARD.skills.map(s => s.id), names = WEAPONS.map(w => w.name.toLowerCase());
  assert.equal(Object.keys(CLASSES).length, 12); assert.equal(WEAPONS.filter(w => w.group === 'simple').at(-1).name, 'Sling');
  for (const [k, c] of Object.entries(CLASSES)) {
    if (c.skills[1] !== 'any') for (const s of c.skills[1].split(' ')) assert.ok(skills.includes(s), k + s);
    for (const w of c.weapons) assert.ok(['simple', 'martial'].includes(w) || names.includes(w), k + w);
    assert.equal(c.saves.length, 2); for (const f of ['plays', 'magic', 'armor']) assert.ok(c[f], k + f);
  }
  for (const b of Object.values(BACKGROUNDS)) { assert.equal(b.split(' ').length, 2); for (const s of b.split(' ')) assert.ok(skills.includes(s), s); }
});
test('weapon proficiency follows the class', () => {
  assert.equal(knowsWeapon({ cls: 'Rogue' }, wpn('Rapier')), true); assert.equal(knowsWeapon({ cls: 'Rogue' }, wpn('Greataxe')), false); assert.equal(knowsWeapon({ cls: 'Wizard' }, wpn('Mace')), false);
  assert.equal(knowsWeapon({ cls: 'Fighter' }, wpn('Maul')), true); assert.equal(knowsWeapon({ cls: 'Witch Hunter' }, wpn('Maul')), null); assert.equal(trainingOf('constructor'), '');
  assert.equal(knowsWeapon({ cls: 'Rogue', training: 'Weapons: greataxes' }, wpn('Greataxe')), true); assert.equal(knowsWeapon({ cls: 'Witch Hunter', training: 'Simple weapons, longswords' }, wpn('Longsword')), true); assert.equal(knowsWeapon({ cls: 'Witch Hunter', training: 'Simple weapons, longswords' }, wpn('Maul')), false);
});
test('a weapon picked by theme gets the best similar numbers', () => {
  const skin = n => SKINS.find(s => s.name === n), who = (cls, str, dex) => ({ cls, training: '', abilities: { str, dex } }), base = (c, n) => dress(c, skin(n)).base;
  assert.ok(SKINS.length > 200); assert.equal(new Set(SKINS.map(s => s.name)).size, SKINS.length);
  for (const s of SKINS) { assert.ok(MASTERIES.some(m => m.id === s.mastery), s.name); assert.match(s.type, /^[a-z]+$/); }
  for (const w of WEAPONS) assert.ok(skin(w.name), w.name);
  for (const cls of Object.keys(CLASSES)) for (const s of SKINS) { const c = who(cls, 10, 16), d = dress(c, s); assert.equal(knowsWeapon(c, wpn(d.base)), true); assert.equal(d.type, s.type); assert.equal(d.mastery, s.mastery); }
  assert.equal(base(who('Fighter', 18, 10), 'Katana'), 'Longsword'); assert.equal(base(who('Fighter', 10, 18), 'Katana'), 'Rapier'); assert.equal(base(who('Fighter', 18, 10), 'Zweihander'), 'Greatsword');
  assert.equal(base(who('Fighter', 18, 10), 'Naginata'), 'Glaive'); assert.equal(base(who('Fighter', 10, 18), 'Sniper rifle'), 'Heavy crossbow'); assert.equal(base(who('Wizard', 8, 14), 'Revolver'), 'Light crossbow'); assert.equal(base(who('Wizard', 14, 8), 'Katana'), 'Quarterstaff');
  assert.equal(base(who('Barbarian', 18, 10), 'Dagger'), 'Dagger'); assert.equal(base(who('Cleric', 16, 10), 'Bullwhip'), 'Quarterstaff');
  const mix = dress(who('Fighter', 18, 10), skin('Flaming sword')); assert.deepEqual([mix.damage, mix.type, mix.mastery], ['1d8', 'fire', 'graze']);
  assert.equal(reachOf(wpn('Glaive')), 'Reach 10 ft'); assert.equal(reachOf(wpn('Longbow')), 'Range 150/600 ft');
  assert.deepEqual(findSkins(SKINS, 'laser sw').map(s => s.name), ['Double-bladed laser sword', 'Laser sword']);
});
test('armor class follows Dexterity, armor, shield, items and homebrew', () => {
  const t = newTable({}), c = addChar(t, { name: 'A', armor: { id: 'none' }, abilities: { dex: 16, con: 14, wis: 14 } }), ac = armor => armorClass(t.rules, { ...c, armor: { shield: false, bonus: 0, ...armor } });
  assert.equal(ac({ id: 'none' }), 13); assert.equal(ac({ id: 'studded' }), 15); assert.equal(ac({ id: 'scale' }), 16); assert.equal(ac({ id: 'plate', shield: true }), 20); assert.equal(ac({ id: 'barbarian' }), 15); assert.equal(ac({ id: 'monk', shield: true }), 15); assert.equal(ac({ id: 'leather', bonus: 3 }), 17); assert.equal(ac({ id: 'gone' }), 13);
  let u = apply(t, dm, 'rules.set', { list: 'armors', entry: { name: 'Bone', base: 9, dex: 'none', plus: 'con' } });
  u = apply(u, { role: 'player', charId: c.id }, 'char.update', { patch: { armor: { id: u.rules.armors[0].id } } }); assert.equal(armorClass(u.rules, u.chars[c.id]), 11);
  u = apply(u, dm, 'item.give', { charId: c.id, item: { name: 'Ring', target: 'ac', value: 1, worn: true } }); assert.equal(armorClass(u.rules, u.chars[c.id]), 12);
  u = apply(u, dm, 'char.update', { charId: c.id, patch: { armor: null, ac: 21 } }); assert.equal(armorClass(u.rules, u.chars[c.id]), 22);
});
test('games saved before armor and background rules still open', () => {
  const t = newTable({}); delete t.rules.armors; delete t.rules.backgroundSkills; const c = addChar(t, { name: 'Old', ac: 17 }); delete c.armor; delete c.training;
  assert.deepEqual(armorFor(t.rules, c), { total: 17, parts: [['Set by hand', 17]] }); assert.equal(apply(t, dm, 'rules.set', { list: 'armors', entry: { name: 'X' } }).rules.armors.length, 1);
});
test('each class sees what it can do with every part of a turn', () => {
  for (const cls of [...Object.keys(CLASSES), 'Witch Hunter', 'constructor']) for (const level of [1, 5, 20]) { const t = newTable({}), all = optionsFor(t.rules, addChar(t, { name: 'A', cls, level })); for (const [k, l] of Object.entries(all)) { assert.ok(l.length || k === 'bonus', cls + k); for (const o of l) assert.doesNotMatch(o.name + o.text, /undefined|NaN/); assert.equal(new Set(l.map(o => o.name)).size, l.length); } }
  const t = newTable({}), names = (cls, level, cost, x = {}) => optionsFor(t.rules, addChar(t, { name: 'A', cls, level, ...x }))[cost].map(o => o.name);
  assert.ok(!names('Rogue', 1, 'bonus').includes('Cunning Action: Hide')); assert.ok(names('Rogue', 2, 'bonus').includes('Cunning Action: Hide')); assert.ok(names('Rogue', 5, 'reaction').includes('Uncanny Dodge')); assert.ok(!names('Paladin', 1, 'action').includes('Cast a spell'));
  assert.ok(names('Fighter', 1, 'bonus', { weapons: [wpn('Dagger'), wpn('Handaxe')] }).includes('Attack with your other hand')); assert.ok(names('Fighter', 1, 'bonus', { items: [{ name: 'P', potion: true }] }).includes('Drink a potion'));
  assert.match(optionsFor(t.rules, addChar(t, { name: 'F', cls: 'Fighter', level: 11 })).action.find(o => o.name === 'Attack').text, /3 attacks/);
});
test('movement is counted, dashing adds to it, and a new turn resets it', () => {
  let t = newTable({}); const c = addChar(t, { name: 'A', cls: 'Rogue', level: 2 }), me = { role: 'player', charId: c.id }, now = () => t.chars[c.id];
  t = apply(t, dm, 'combat.start', {}); t = apply(t, dm, 'combat.begin', {});
  t = apply(t, me, 'move.spend', { feet: 25 }); assert.equal(feetLeft(now()), 5); t = apply(t, me, 'move.spend', { feet: 25 }); assert.equal(feetLeft(now()), 0);
  t = apply(t, me, 'move.dash', { cost: 'bonus' }); assert.equal(feetLeft(now()), 30); assert.equal(now().used.bonus, 1); assert.throws(() => apply(t, me, 'move.dash', { cost: 'bonus' }), /already used/);
  t = apply(t, me, 'turn.end', {}); assert.equal(feetLeft(now()), 30);
  delete t.chars[c.id].options; t = apply(t, me, 'option.set', { option: { name: 'Breath weapon', cost: 'action', text: 'Fire' } }); assert.equal(optionsFor(t.rules, now()).action.find(o => o.name === 'Breath weapon').own, true);
  t = apply(t, me, 'option.remove', { id: now().options[0].id }); assert.equal(now().options.length, 0);
});
