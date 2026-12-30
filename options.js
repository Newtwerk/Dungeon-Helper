// What a character can do with each part of a turn, before spells, items and subclass features.
//   optionsFor(rules, c) -> { actionId: [{ name, text, own, dash, id }] }
// "own" marks what comes from the character rather than from the basic rules.
import { abilityMod, profBonus, rollFor, signed } from './engine.js';
import { POTION_COST } from './rules.js';

const at = (level, steps) => steps.reduce((v, [l, x]) => (level >= l ? x : v), steps[0][1]);
const times = n => (n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`);

// level, cost, name, text. The text gets n: the level, the ability modifiers and the save numbers.
const FEATURES = {
  Barbarian: [
    [1, 'bonus', 'Rage', n => `For 1 minute you have advantage on Strength checks and saves, resist bludgeoning, piercing and slashing damage, and add ${at(n.l, [[1, 2], [9, 3], [16, 4]])} damage to melee hits that use Strength. Not in heavy armor. ${n.l >= 20 ? 'No limit on uses.' : times(at(n.l, [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]])) + ' per long rest.'}`],
    [2, 'action', 'Reckless Attack', () => 'On your first attack of the turn, choose advantage on melee Strength attacks this turn. Attacks against you have advantage until your next turn.'],
    [5, 'move', 'Fast Movement', () => 'Your speed is 10 ft higher when you aren’t in heavy armor. Include it in your speed on the Sheet tab.']],
  Bard: [
    [1, 'bonus', 'Bardic Inspiration', n => `A creature within 60 ft that can hear you gets a d${at(n.l, [[1, 6], [5, 8], [10, 10], [15, 12]])} to add to one check, attack or save in the next 10 minutes. ${times(Math.max(1, n.cha))} per ${n.l >= 5 ? 'short or long' : 'long'} rest.`],
    [6, 'action', 'Countercharm', () => 'Until the end of your next turn, you and friends within 30 ft have advantage on saves against being frightened or charmed.']],
  Cleric: [
    [2, 'action', 'Channel Divinity: Turn Undead', n => `Undead within 30 ft that see or hear you make a DC ${n.dc('wis')} Wisdom save or flee for 1 minute.${n.l >= 5 ? ' The weakest ones are destroyed.' : ''} ${times(at(n.l, [[2, 1], [6, 2], [18, 3]]))} per short or long rest, shared with your domain’s option.`],
    [10, 'action', 'Divine Intervention', n => (n.l >= 20 ? 'Call on your god for help. It works without a roll.' : `Call on your god and roll d100. It works on ${n.l} or lower.`) + ' After it works, wait 7 days.']],
  Druid: [
    [2, 'action', 'Wild Shape', n => `Turn into a beast you have seen, up to challenge rating ${at(n.l, [[2, '1/4 with no flying or swimming speed'], [4, '1/2 with no flying speed'], [8, '1']])}, for ${Math.floor(n.l / 2)} ${n.l < 4 ? 'hour' : 'hours'}. ${n.l >= 20 ? 'No limit on uses.' : 'Twice per short or long rest.'}`],
    [2, 'bonus', 'Leave Wild Shape', () => 'Return to your normal form early.']],
  Fighter: [
    [1, 'bonus', 'Second Wind', n => `Regain 1d10 + ${n.l} hit points. Once per short or long rest.`],
    [2, 'action', 'Action Surge', n => `Take one more action this turn. This doesn’t cost your action. ${times(n.l >= 17 ? 2 : 1)} per short or long rest${n.l >= 17 ? ', but only once a turn' : ''}.`]],
  Monk: [
    [1, 'bonus', 'Martial Arts', n => `After you use the Attack action with an unarmed strike or monk weapon, make one unarmed strike. It deals 1d${n.fist} and your Strength or Dexterity modifier. No armor or shield.`],
    [2, 'bonus', 'Flurry of Blows', () => '1 ki, right after the Attack action: make two unarmed strikes.'],
    [2, 'bonus', 'Patient Defense', () => '1 ki: Dodge.'],
    [2, 'bonus', 'Step of the Wind: Dash', () => '1 ki: Dash, and your jump distance doubles this turn.', true],
    [2, 'bonus', 'Step of the Wind: Disengage', () => '1 ki: Disengage, and your jump distance doubles this turn.'],
    [2, 'move', 'Unarmored Movement', n => `Your speed is ${at(n.l, [[2, 10], [6, 15], [10, 20], [14, 25], [18, 30]])} ft higher without armor or a shield. Include it in your speed on the Sheet tab.${n.l >= 9 ? ' You can move along walls and across liquids on your turn.' : ''}`],
    [3, 'reaction', 'Deflect Missiles', n => `When a ranged weapon hits you, reduce the damage by 1d10 ${signed(n.dex + n.l)}. If that brings it to 0, you can catch it and spend 1 ki to throw it back.`],
    [4, 'reaction', 'Slow Fall', n => `Take ${5 * n.l} less damage from falling.`],
    [5, 'action', 'Stunning Strike', n => `1 ki when you hit with a melee weapon attack: the target makes a DC ${n.dc('wis')} Constitution save or is stunned until the end of your next turn.`],
    [7, 'action', 'Stillness of Mind', () => 'End one effect that is charming or frightening you.'],
    [18, 'action', 'Empty Body', () => '4 ki: be invisible for 1 minute and resist all damage except force.']],
  Paladin: [
    [1, 'action', 'Lay on Hands', n => `Touch a creature and heal it from a pool of ${5 * n.l} hit points, or spend 5 to cure a disease or poison. The pool refills on a long rest.`],
    [1, 'action', 'Divine Sense', n => `Until the end of your next turn, sense celestials, fiends and undead within 60 ft. ${times(Math.max(1, 1 + n.cha))} per long rest.`],
    [2, 'action', 'Divine Smite', () => 'When you hit with a melee weapon, spend a spell slot for 2d8 more radiant damage, plus 1d8 for each slot level above 1st, up to 5d8. Undead and fiends take another 1d8.'],
    [3, 'action', 'Channel Divinity', () => 'Use one of the options from your sacred oath. Some take a bonus action. Once per short or long rest.'],
    [14, 'action', 'Cleansing Touch', n => `End one spell on yourself or a willing creature you touch. ${times(Math.max(1, n.cha))} per long rest.`]],
  Ranger: [
    [3, 'action', 'Primeval Awareness', () => 'Spend a spell slot to sense whether certain creature types, such as dragons, fiends and undead, are within 1 mile, for 1 minute per slot level.'],
    [8, 'move', 'Land’s Stride', () => 'Nonmagical difficult terrain costs you no extra movement.'],
    [14, 'bonus', 'Vanish', () => 'Hide.']],
  Rogue: [
    [1, 'action', 'Sneak Attack', n => `Once a turn, add ${Math.ceil(n.l / 2)}d6 damage when you hit with a finesse or ranged weapon and have advantage, or when a friend is within 5 ft of the target and you don’t have disadvantage.`],
    [2, 'bonus', 'Cunning Action: Dash', () => 'Move up to your speed again.', true],
    [2, 'bonus', 'Cunning Action: Disengage', () => 'Your movement doesn’t provoke opportunity attacks this turn.'],
    [2, 'bonus', 'Cunning Action: Hide', n => `Make a Stealth check${n.stealth}.`],
    [5, 'reaction', 'Uncanny Dodge', () => 'When an attacker you can see hits you, halve the damage.']],
  Sorcerer: [
    [2, 'bonus', 'Flexible Casting', n => `Turn sorcery points into a spell slot, or a slot into points. You have ${n.l} points per long rest.`],
    [3, 'bonus', 'Quickened Spell', () => 'If you chose this Metamagic: 2 sorcery points to cast a spell that takes an action as a bonus action.']],
  Warlock: [[11, 'action', 'Mystic Arcanum', () => 'Cast each of your arcanum spells once per long rest without a spell slot.']],
  Wizard: [],
};
const ATTACKS = { Barbarian: [5], Fighter: [5, 11, 20], Monk: [5], Paladin: [5], Ranger: [5] };
const CASTS = { Bard: 1, Cleric: 1, Druid: 1, Sorcerer: 1, Warlock: 1, Wizard: 1, Paladin: 2, Ranger: 2 };
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);

export function optionsFor(rules, c) {
  const out = Object.fromEntries(rules.actions.map(a => [a.id, []])), add = (cost, x) => out[cost]?.push(x);
  const l = c.level, mod = a => abilityMod(c, a), stealth = rollFor(rules, c, 'skill', 'stealth');
  const n = { l, dex: mod('dex'), cha: mod('cha'), fist: at(l, [[1, 4], [5, 6], [11, 8], [17, 10]]), dc: a => 8 + profBonus(rules, c) + mod(a), stealth: stealth ? ` at ${signed(stealth.total)}` : '' };

  for (const [level, cost, name, text, dash] of own(FEATURES, c.cls) || []) if (l >= level) add(cost, { name, text: text(n), own: true, dash });
  const casts = l >= (own(CASTS, c.cls) ?? 99);
  if (casts) {
    add('action', { name: 'Cast a spell', text: 'Most spells and cantrips take an action.', own: true });
    add('bonus', { name: 'Cast a bonus action spell', text: 'Only spells that say so. The only other spell you can cast that turn is a cantrip that takes an action.', own: true });
    add('reaction', { name: 'Cast a reaction spell', text: 'Only spells that say so, when their trigger happens.', own: true });
  }
  // Options the player or DM added: race, subclass, feats, homebrew
  for (const o of c.options || []) add(own(out, o.cost) ? o.cost : rules.actions[0]?.id, { ...o, own: true });

  const attacks = 1 + (own(ATTACKS, c.cls) || []).filter(x => l >= x).length;
  add('action', { name: 'Attack', text: attacks > 1 ? `Make ${attacks} attacks. You can move between them.` : 'Make one attack.' });
  add('action', { name: 'Grapple or shove', text: `In place of one attack. Roll Athletics${(r => (r ? ` at ${signed(r.total)}` : ''))(rollFor(rules, c, 'skill', 'athletics'))} against the target’s Athletics or Acrobatics.` });
  add('action', { name: 'Dash', text: `Move another ${c.speed} ft this turn.`, dash: true });
  add('action', { name: 'Disengage', text: 'Your movement doesn’t provoke opportunity attacks this turn.' });
  add('action', { name: 'Dodge', text: 'Until your next turn, attacks against you have disadvantage and you have advantage on Dexterity saves.' });
  add('action', { name: 'Help', text: 'A friend gets advantage on their next check, or on their next attack against a creature within 5 ft of you.' });
  add('action', { name: 'Hide', text: `Make a Stealth check${n.stealth}.` });
  add('action', { name: 'Ready', text: 'Choose a trigger and what you’ll do. When it happens, use your reaction to do it.' });
  add('action', { name: 'Search or use an object', text: 'Look for something, or use an item that needs your full attention.' });
  const potions = c.items.filter(i => i.potion);
  for (const [how, cost] of Object.entries(POTION_COST)) if (potions.length) add(cost, { name: how === 'drink' ? 'Drink a potion' : 'Throw a potion', text: `You have ${potions.map(i => i.name + (i.qty > 1 ? ` ×${i.qty}` : '')).join(', ')}. Use it from your Bag.` });
  const light = c.weapons.filter(w => /\blight\b/i.test(w.props) && !(w.range && !/thrown/i.test(w.props)));
  if (light.length > 1) add('bonus', { name: 'Attack with your other hand', text: `After attacking with a light weapon, attack with a different one: ${light.map(w => w.name).join(', ')}. Don’t add your ability modifier to the damage.${light.some(w => w.mastery === 'nick' && w.prof) ? ' With Nick, this is part of your action instead.' : ''}` });
  add('reaction', { name: 'Opportunity attack', text: 'When an enemy you can see leaves your reach, make one melee attack against it.' });
  add('reaction', { name: 'Do what you readied', text: 'If you used the Ready action and its trigger happens.' });
  const str = c.abilities.str ?? 10;
  add('move', { name: 'Split it up', text: 'Move before, between and after your action and attacks.' });
  add('move', { name: 'Stand up', text: `Costs ${Math.floor(c.speed / 2)} ft.` });
  add('move', { name: 'Climb, swim, crawl or cross difficult ground', text: 'Every foot costs 1 extra foot.' });
  add('move', { name: 'Jump', text: `After a 10 ft run: up to ${str} ft across or ${Math.max(0, 3 + mod('str'))} ft up. From standing, half that.` });
  return out;
}
// Feet of movement left this turn
export const feetLeft = c => Math.max(0, c.speed * (1 + (c.used.dash || 0)) - (c.used.feet || 0));
