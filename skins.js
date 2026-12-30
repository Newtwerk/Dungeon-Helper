// Weapons by theme. The player picks one of these; the app finds the numbers.
//   Name | the 5e weapon it handles like | damage type | mastery
// Damage type and mastery belong to the skin, and default to those of the 5e weapon it handles like.
// Dice, reach, range and properties come from the best similar weapon the character is trained with.
import { WEAPONS } from './rules.js';
import { knowsWeapon } from './classes.js';
import { abilityMod } from './engine.js';

const LIST = {
  'Swords and knives': `Longsword|Longsword
Shortsword|Shortsword
Greatsword|Greatsword
Rapier|Rapier
Scimitar|Scimitar
Dagger|Dagger
Arming sword|Longsword
Bastard sword|Longsword
Broadsword|Longsword||topple
Backsword|Longsword
Bone sword|Longsword
Bowie knife|Dagger|slashing
Butcher's knife|Dagger|slashing
Butterfly knife|Dagger
Butterfly swords|Scimitar
Cane sword|Rapier
Claymore|Greatsword
Combat knife|Dagger||vex
Cutlass|Scimitar||sap
Dao|Longsword||cleave
Dirk|Dagger
Estoc|Greatsword|piercing|vex
Executioner's sword|Greatsword||cleave
Falchion|Longsword||cleave
Flamberge|Greatsword
Flyssa|Longsword|piercing|vex
Gladius|Shortsword
Hook sword|Scimitar||topple
Jian|Rapier
Kama|Sickle
Karambit|Dagger|slashing
Katana|Longsword||graze
Katar|Shortsword
Khopesh|Longsword||topple
Kitchen knife|Dagger
Kris|Dagger
Kukri|Dagger|slashing
Letter opener|Dagger
Machete|Scimitar||sap
Main-gauche|Dagger||sap
Meteor-iron sword|Longsword|force
Nodachi|Greatsword||cleave
Obsidian blade|Longsword||graze
Odachi|Greatsword||cleave
Parrying dagger|Dagger||sap
Sabre|Rapier|slashing
Sai|Dagger||sap
Shiv|Dagger
Sickle|Sickle
Smallsword|Rapier
Spatha|Longsword
Stake|Dagger
Stiletto|Dagger||vex
Sword breaker|Dagger||sap
Switchblade|Dagger
Tanto|Dagger
Talwar|Scimitar
Urumi|Whip||cleave
Wakizashi|Shortsword|slashing
Zweihander|Greatsword`,
  'Axes and picks': `Battleaxe|Battleaxe
Greataxe|Greataxe
Handaxe|Handaxe
War pick|War pick
Bearded axe|Battleaxe
Cleaver|Handaxe
Dane axe|Greataxe
Double-bitted axe|Greataxe
Fire axe|Greataxe||topple
Hatchet|Handaxe
Hoe|Quarterstaff|slashing
Ice axe|Handaxe|piercing
Labrys|Greataxe
Lumber axe|Greataxe||topple
Mattock|Maul|piercing
Pickaxe|War pick||topple
Throwing axe|Handaxe
Tomahawk|Handaxe`,
  'Hammers, clubs and staffs': `Club|Club
Greatclub|Greatclub
Light hammer|Light hammer
Mace|Mace
Maul|Maul
Morningstar|Morningstar
Quarterstaff|Quarterstaff
Warhammer|Warhammer
Anchor|Maul||push
Baseball bat|Mace||push
Baton|Club||sap
Bo staff|Quarterstaff
Bone club|Greatclub
Brass knuckles|Club||vex
Cane|Quarterstaff||sap
Crowbar|Mace||topple
Cricket bat|Mace||push
Cudgel|Club||sap
Frying pan|Mace
Gauntlet|Club||push
Hockey stick|Quarterstaff||topple
Jo staff|Quarterstaff||sap
Kanabo|Maul||push
Lead pipe|Mace
Mallet|Light hammer
Oar|Greatclub
Piano wire and pegs|Club|slashing|sap
Rolling pin|Club
Sceptre|Mace
Shillelagh|Quarterstaff||push
Shovel|Greatclub|slashing|topple
Sledgehammer|Maul
Spiked bat|Morningstar
Spiked gauntlet|Club|piercing|vex
Stone hammer|Warhammer
Street sign|Greatclub|slashing|cleave
Tetsubo|Maul
Tonfa|Club||sap
Truncheon|Club||sap
War fan|Club|slashing|sap
Wizard's staff|Quarterstaff
Wrench|Mace`,
  'Spears and polearms': `Spear|Spear
Trident|Trident
Glaive|Glaive
Halberd|Halberd
Pike|Pike
Lance|Lance
Bardiche|Halberd
Bec de corbin|Halberd|piercing|topple
Bill hook|Halberd||topple
Boar spear|Spear||push
Boathook|Pike||topple
Fauchard|Glaive
Guandao|Glaive||cleave
Guisarme|Halberd||topple
Lucerne hammer|Halberd|bludgeoning|push
Naginata|Glaive
Partisan|Pike||sap
Pitchfork|Trident
Poleaxe|Halberd||topple
Ranseur|Pike||sap
Scythe|Glaive||cleave
Sharpened stick|Spear
Voulge|Halberd
War scythe|Glaive
Yari|Pike||vex`,
  'Whips, chains and flails': `Flail|Flail
Whip|Whip
Ball and chain|Flail||topple
Barbed whip|Whip||vex
Bladed yo-yo|Whip||vex
Bullwhip|Whip
Cat o' nine tails|Whip||sap
Chain|Whip|bludgeoning|topple
Chain sickle (kusarigama)|Whip||topple
Meteor hammer|Whip|bludgeoning|push
Nunchaku|Club||nick
Rope dart|Whip|piercing|vex
Spiked chain|Whip|piercing|topple
Three-section staff|Quarterstaff||sap`,
  'Thrown weapons': `Javelin|Javelin
Dart|Dart
Bolas|Dart|bludgeoning|topple
Boomerang|Handaxe|bludgeoning
Bricks|Light hammer||sap
Chakram|Handaxe
Harpoon|Javelin
Kunai|Dagger
Net of hooks|Dart||slow
Pilum|Javelin||sap
Playing cards|Dart|slashing
Shuriken|Dart|slashing
Throwing hammer|Light hammer||push
Throwing knives|Dagger||vex
Throwing stars|Dart|slashing`,
  'Bows, crossbows and slings': `Shortbow|Shortbow
Longbow|Longbow
Light crossbow|Light crossbow
Heavy crossbow|Heavy crossbow
Hand crossbow|Hand crossbow
Sling|Sling
Blowgun|Blowgun
Arbalest|Heavy crossbow
Atlatl|Javelin||vex
Composite bow|Longbow||vex
Compound bow|Longbow||vex
Daikyu|Longbow
Hunting bow|Shortbow
Recurve bow|Shortbow
Repeating crossbow|Light crossbow||vex
Slingshot|Sling||vex
Speargun|Light crossbow
Staff sling|Sling||push
Wrist crossbow|Hand crossbow`,
  'Guns': `Assault rifle|Longbow||vex
Blunderbuss|Heavy crossbow
Derringer|Hand crossbow
Dueling pistol|Hand crossbow
Flintlock pistol|Hand crossbow
Grenade launcher|Heavy crossbow|fire|push
Hunting rifle|Heavy crossbow||slow
Machine gun|Heavy crossbow||slow
Musket|Heavy crossbow
Nail gun|Hand crossbow||slow
Pistol|Hand crossbow
Revolver|Hand crossbow
Shotgun|Heavy crossbow||push
Sniper rifle|Heavy crossbow||vex
Submachine gun|Shortbow||slow
Tranquilizer gun|Light crossbow|poison|slow`,
  'Magic and science fiction': `Acid sprayer|Light crossbow|acid|slow
Alien ray gun|Hand crossbow|force
Chainsaw|Greataxe||graze
Chainsword|Greatsword||cleave
Claws|Shortsword|slashing|nick
Crystal ball|Light hammer|psychic|sap
Double-bladed laser sword|Quarterstaff|radiant|cleave
Electric baton|Club|lightning|sap
Energy bow|Longbow|radiant|vex
Flame thrower|Light crossbow|fire|graze
Flaming sword|Longsword|fire|graze
Freeze ray|Light crossbow|cold
Frost axe|Battleaxe|cold|slow
Gunblade|Longsword||push
Ice blade|Longsword|cold|slow
Laser pistol|Hand crossbow|radiant
Laser rifle|Longbow|radiant|vex
Laser sword|Longsword|radiant|vex
Lightning spear|Spear|lightning|vex
Necrotic scythe|Glaive|necrotic
Plasma cutter|Shortsword|fire|graze
Plasma rifle|Longbow|fire|push
Poisoned blade|Shortsword|poison|sap
Power fist|Mace|force|push
Psychic blade|Shortsword|psychic
Railgun|Heavy crossbow|lightning
Shadow blade|Shortsword|necrotic
Sonic hammer|Warhammer|thunder
Stun gun|Dagger|lightning|sap
Taser whip|Whip|lightning
Thunder drum|Maul|thunder|push
Vibroblade|Shortsword|force|graze`,
  'Whatever is to hand': `Antlers|Shortsword
Banjo|Mace||push
Bar stool|Greatclub||topple
Book|Club||sap
Broken bottle|Dagger|slashing|vex
Broom|Quarterstaff||push
Cast-iron pot|Mace||sap
Fishing rod|Whip|piercing|slow
Garden shears|Shortsword|slashing|nick
Guitar|Greatclub
Hairpin|Dagger||vex
Ladder|Greatclub||topple
Lute|Mace
Meat hook|Sickle|piercing|topple
Parasol|Rapier||sap
Quill|Dagger
Rake|Quarterstaff|piercing|topple
Scissors|Dagger|slashing
Tooth or tusk|Dagger
Torch|Club|fire|graze
Umbrella|Rapier||sap`,
};
const real = Object.fromEntries(WEAPONS.map(w => [w.name, w]));
export const SKINS = Object.entries(LIST).flatMap(([group, text]) => text.split('\n').map(line => {
  const [name, like, type, mastery] = line.split('|').map(s => s.trim());
  return { name, group, like, type: type || real[like].type, mastery: mastery || real[like].mastery };
}));

/* ---------- matching ---------- */
const shape = w => { const p = w.props.toLowerCase(), thrown = p.includes('thrown'); return {
  shoots: !!w.range && !thrown, dart: w.name === 'Dart', thrown, slow: p.includes('loading'), reach: p.includes('reach'), two: p.includes('two-handed'),
  size: p.includes('light') ? 0 : p.includes('heavy') ? 2 : 1 }; };
// How far apart two weapons are, measured in points of average damage.
function apart(a, b) {
  const x = shape(a), y = shape(b);
  return (x.shoots !== y.shoots && 50) + (x.dart !== y.dart && 6) + (x.two !== y.two && (x.shoots ? 2 : 4)) + (x.reach !== y.reach && 4) + Math.abs(x.size - y.size) * (x.shoots ? 1.5 : 3) + (y.slow && !x.slow && 2)
    + (x.thrown && !y.thrown ? 4 : !x.thrown && y.thrown ? 2 : 0) + (a.type !== b.type && 0.25) - (a.name === b.name && 1);
}
const average = d => { const m = /^(\d+)d(\d+)$/.exec(d); return m ? m[1] * (Number(m[2]) + 1) / 2 : Number(d) || 0; };
// Monks can use Dexterity with shortswords and with simple melee weapons that aren't heavy or two-handed.
const handled = (c, w) => (c.cls === 'Monk' && w.ability === 'str' && w.group === 'simple' && !shape(w).two ? { ...w, ability: 'finesse' } : w);
const modWith = (c, w) => (w.ability === 'finesse' ? Math.max(abilityMod(c, 'str'), abilityMod(c, 'dex')) : abilityMod(c, w.ability));

// The weapon this character is trained with that is closest to the skin and best for their scores.
export function baseFor(c, skin) {
  const like = real[skin.like];
  const known = WEAPONS.filter(w => knowsWeapon(c, w) !== false && (w.name !== 'Lance' || like === w)).map(w => handled(c, w));
  const score = w => average(w.damage) + (/versatile/i.test(w.props) && 0.5) + 2 * modWith(c, w) - apart(like, w);
  return known.sort((a, b) => score(b) - score(a))[0];
}
// Everything but the player's own name, look and bonus. null when the character is trained with no weapon at all.
export function dress(c, skin) {
  if (skin.whole) return { ...skin.whole, base: skin.name, skin: skin.name, prof: true };
  const b = baseFor(c, skin); if (!b) return null;
  return { damage: b.damage, ability: b.ability, props: b.props, range: b.range, base: b.name, skin: skin.name, type: skin.type, mastery: skin.mastery, prof: true };
}
// Weapons the DM made for this game come first and keep their own numbers.
export const skinsFor = rules => [...rules.weapons.map(w => ({ name: w.name, group: 'From this game', type: w.type, mastery: w.mastery, whole: { damage: w.damage, type: w.type, ability: w.ability, props: w.props, range: w.range, mastery: w.mastery } })), ...SKINS];
export const findSkins = (all, text) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return all.filter(s => words.every(q => (s.name + ' ' + s.group).toLowerCase().includes(q))); };
export const reachOf = w => (w.range && !/thrown/i.test(w.props) ? `Range ${w.range} ft` : `Reach ${/reach/i.test(w.props) ? 10 : 5} ft${w.range ? `, or thrown ${w.range} ft` : ''}`);
