// A made-up party, for trying the app on one device.
import { newTable, addChar, apply } from './engine.js';
import { WEAPONS } from './rules.js';
const w = (n, x = {}) => ({ ...WEAPONS.find(y => y.name === n), ...x });
const party = [
  { name: 'Thorn', player: 'Jake', cls: 'Ranger', level: 5, armor: { id: 'leather' }, maxHp: 44, hp: 38, gold: 62, abilities: { str: 12, dex: 18, con: 14, int: 10, wis: 16, cha: 8 }, saves: { str: true, dex: true }, skills: { perception: 1, stealth: 1, survival: 2, nature: 1 },
    weapons: [w('Longbow'), w('Shortsword'), w('Dagger')], items: [{ name: 'Potion of Healing', qty: 2, potion: true, dice: '2d4+2', effect: 'heal' }, { name: 'Cloak of Protection', target: 'save', value: 1, worn: true, text: 'Grey wool with a silver clasp' }, { name: 'Rope, 50 ft', qty: 1 }], resources: [{ name: '1st-level spell slots', max: 4, used: 1 }] },
  { name: 'Brunna', player: 'Mia', cls: 'Fighter', level: 5, armor: { id: 'chainmail', shield: true }, maxHp: 52, hp: 52, gold: 18, abilities: { str: 18, dex: 12, con: 16, int: 8, wis: 12, cha: 10 }, saves: { str: true, con: true }, skills: { athletics: 1, intimidation: 1 },
    weapons: [w('Battleaxe', { bonus: 1, name: 'Battleaxe +1' }), w('Handaxe')], items: [{ name: "Alchemist's fire", qty: 1, potion: true, dice: '1d4', effect: 'harm' }], resources: [{ name: 'Second Wind', max: 1, reset: 'short' }, { name: 'Action Surge', max: 1, reset: 'short' }] },
  { name: 'Pell', player: 'Sam', cls: 'Wizard', level: 5, armor: { id: 'mage' }, maxHp: 27, hp: 19, gold: 140, abilities: { str: 8, dex: 14, con: 12, int: 18, wis: 13, cha: 11 }, saves: { int: true, wis: true }, skills: { arcana: 1, history: 1, investigation: 1 },
    weapons: [w('Quarterstaff')], items: [{ name: 'Spellbook' }], resources: [{ name: '3rd-level spell slots', max: 2 }] },
];
export function sampleTable() {
  let t = newTable({ name: 'The Sunken Chapel', kind: 'oneshot', code: 'SAMPLE' });
  for (const c of party) addChar(t, c);
  const dm = { role: 'dm' }; t = apply(t, dm, 'monster.add', { name: 'Drowned Acolyte', hp: 22, ac: 13, init: 1, count: 2 }); t = apply(t, dm, 'monster.add', { name: 'Chapel Warden', hp: 60, ac: 16, init: 0, hidden: true });
  const [a, b] = Object.values(t.monsters); Object.keys(t.chars).forEach((c, i) => { a.dist[c] = 20 + i * 15; b.dist[c] = 45 - i * 10; });
  return t;
}
