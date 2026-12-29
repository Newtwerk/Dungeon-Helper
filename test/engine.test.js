import test from 'node:test';
import assert from 'node:assert/strict';
import { newTable, addChar, apply, viewFor, rollFor, masteryFor, damageFor, cleanRules } from '../engine.js';
import { WEAPONS } from '../rules.js';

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
