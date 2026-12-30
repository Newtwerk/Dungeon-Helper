// The 2014 5e classes, as the new character screen uses them.
//   skills   [how many to choose, from which]. 'any' means every skill.
//   weapons  groups ('simple', 'martial') or single weapon names from rules.js, lower case
//   builds   score priorities for point-buy suggestions, most important first
import { WEAPONS } from './rules.js';

const NAMES = WEAPONS.map(w => w.name.toLowerCase());
export const CLASSES = {
  Barbarian: { die: 12, saves: ['str', 'con'], skills: [2, 'animal athletics intimidation nature perception survival'], armor: 'light and medium armor, shields', weapons: ['simple', 'martial'],
    plays: 'You charge in and refuse to fall. Raging makes your hits harder and lets you shrug off much of the damage coming back, so you stand in front and draw attention away from your friends. It is one of the simplest classes to run.', magic: 'None. You can’t cast or concentrate on spells while raging.', builds: [['Hard hitter', 'str con dex wis cha int']] },
  Bard: { die: 8, saves: ['dex', 'cha'], skills: [3, 'any'], armor: 'light armor', weapons: ['simple', 'hand crossbow', 'longsword', 'rapier', 'shortsword'], tools: 'three musical instruments you choose',
    plays: 'You make everyone else better. You hand out inspiration dice, talk your way through trouble, and have a spell or a skill for almost any problem. You do a bit of everything and shine outside of fights.', magic: 'Full spellcaster from level 1, using Charisma. Strong at charming, healing and tricking.', builds: [['Performer', 'cha dex con wis int str']] },
  Cleric: { die: 8, saves: ['wis', 'cha'], skills: [2, 'history insight medicine persuasion religion'], armor: 'light and medium armor, shields', weapons: ['simple'],
    plays: 'You carry a god’s power. You heal, protect and strengthen the party, and can hold your own near the front. The domain you pick at level 1 decides whether you lean toward healing, fighting or blasting, and some domains add heavy armor.', magic: 'Full spellcaster from level 1, using Wisdom. You can change your prepared spells every day.', builds: [['Armored priest', 'wis con str dex cha int'], ['Light-footed priest', 'wis dex con cha int str']] },
  Druid: { die: 8, saves: ['int', 'wis'], skills: [2, 'arcana animal insight medicine nature perception religion survival'], armor: 'light and medium armor and shields, but not metal ones', weapons: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'], tools: 'herbalism kit, and the secret language Druidic',
    plays: 'You command nature. You shape the battlefield with vines, storms and summoned beasts, and from level 2 you can turn into animals to scout or fight. There is a lot to keep track of, and a lot you can do.', magic: 'Full spellcaster from level 1, using Wisdom. You can change your prepared spells every day.', builds: [['Spellcaster', 'wis con dex int cha str']] },
  Fighter: { die: 10, saves: ['str', 'con'], skills: [2, 'acrobatics animal athletics history insight intimidation perception survival'], armor: 'all armor and shields', weapons: ['simple', 'martial'],
    plays: 'You are the weapons expert. You attack more often than anyone else, take a beating, and can push for an extra action when it counts. It is easy to learn and works with a sword, a bow or anything else.', magic: 'None, unless you become an Eldritch Knight at level 3, who learns a few wizard spells.', builds: [['Strength fighter', 'str con dex wis cha int'], ['Archer or duelist', 'dex con wis cha str int']] },
  Monk: { die: 8, saves: ['str', 'dex'], skills: [2, 'acrobatics athletics history insight religion stealth'], armor: 'none, since your training protects you without it', weapons: ['simple', 'shortsword'], tools: 'one artisan’s tool or musical instrument you choose',
    plays: 'You are fast and hard to pin down. You strike several times a turn with fists or simple weapons, dart past the front line, and can stun a dangerous enemy. You do best moving in and out rather than standing still.', magic: 'No spells. From level 2 you spend ki points on extra strikes, dodges and bursts of speed.', builds: [['Martial artist', 'dex wis con str int cha']] },
  Paladin: { die: 10, saves: ['wis', 'cha'], skills: [2, 'athletics insight intimidation medicine persuasion religion'], armor: 'all armor and shields', weapons: ['simple', 'martial'],
    plays: 'You are an armored champion bound by an oath. You hold the front line, heal with a touch, and pour magic into a weapon hit for a huge burst of damage. At higher levels just standing near you protects your friends.', magic: 'Some spells from level 2, using Charisma. You often spend the magic on smiting instead.', builds: [['Holy knight', 'str cha con wis dex int']] },
  Ranger: { die: 10, saves: ['str', 'dex'], skills: [3, 'animal athletics insight investigation nature perception stealth survival'], armor: 'light and medium armor, shields', weapons: ['simple', 'martial'],
    plays: 'You are a hunter and guide. You pick off enemies with a bow or two blades, track anything, and keep the party alive in the wild. You are strongest when exploring and when focusing on one target.', magic: 'Some spells from level 2, using Wisdom. Mostly for hunting, scouting and survival.', builds: [['Archer', 'dex wis con str int cha'], ['Strength ranger', 'str wis con dex int cha']] },
  Rogue: { die: 8, saves: ['dex', 'int'], skills: [4, 'acrobatics athletics deception insight intimidation investigation perception performance persuasion sleight stealth'], armor: 'light armor', weapons: ['simple', 'hand crossbow', 'longsword', 'rapier', 'shortsword'], tools: 'thieves’ tools, and the secret language thieves’ cant',
    plays: 'You strike from the shadows. One well-placed sneak attack a turn does big damage, then you slip away before anyone hits back. Outside of fights you are the best at locks, traps, sneaking and skills in general.', magic: 'None, unless you become an Arcane Trickster at level 3, who learns a few wizard spells.', expertise: true, builds: [['Sneak', 'dex con wis int cha str'], ['Smooth talker', 'dex cha con wis int str']] },
  Sorcerer: { die: 6, saves: ['con', 'cha'], skills: [2, 'arcana deception insight intimidation persuasion religion'], armor: 'none', weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'],
    plays: 'Magic is in your blood. You know fewer spells than a wizard but can bend them, doubling, speeding up or strengthening them as you cast. You hit hard from range and need friends in front of you.', magic: 'Full spellcaster from level 1, using Charisma. You can reshape spells from level 3.', builds: [['Spellcaster', 'cha con dex wis int str']] },
  Warlock: { die: 8, saves: ['wis', 'cha'], skills: [2, 'arcana deception history intimidation investigation nature religion'], armor: 'light armor', weapons: ['simple'],
    plays: 'You made a deal with something powerful. You blast enemies turn after turn with eldritch blast and choose strange lasting gifts called invocations. You have few spells per fight, so you make each one count.', magic: 'Spellcaster from level 1, using Charisma. Only a few spell slots, but they come back on a short rest.', builds: [['Spellcaster', 'cha con dex wis int str']] },
  Wizard: { die: 6, saves: ['int', 'wis'], skills: [2, 'arcana history insight investigation medicine religion'], armor: 'none', weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'light crossbow'],
    plays: 'You solve problems with the right spell. You have the widest choice of magic in the game and can add spells you find to your book. You are fragile, so you stay back and plan ahead.', magic: 'Full spellcaster from level 1, using Intelligence. You prepare spells from your spellbook every day.', builds: [['Spellcaster', 'int con dex wis cha str']] },
};

// The two skills each background gives
export const BACKGROUNDS = {
  Acolyte: 'insight religion', Charlatan: 'deception sleight', Criminal: 'deception stealth', Entertainer: 'acrobatics performance', 'Folk hero': 'animal survival',
  'Guild artisan': 'insight persuasion', Hermit: 'medicine religion', Noble: 'history persuasion', Outlander: 'athletics survival', Sage: 'arcana history',
  Sailor: 'athletics perception', Soldier: 'athletics intimidation', Urchin: 'sleight stealth',
};
const own = k => (Object.hasOwn(CLASSES, k) ? CLASSES[k] : null);
const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0]);
export const weaponText = k => { const w = own(k).weapons; return list(w.map(x => (x === 'simple' || x === 'martial' ? x + ' weapons' : x === 'quarterstaff' ? 'quarterstaffs' : x + 's'))); };
export const trainingOf = k => { const x = own(k); return x ? `Armor: ${x.armor}.\nWeapons: ${weaponText(k)}.${x.tools ? `\nTools and languages: ${x.tools}.` : ''}` : ''; };
// Whether a character can use a weapon: from their class, or from what their proficiencies say (race, feats, a custom class).
// null when nothing says which weapons they know.
export function knowsWeapon(c, weapon) {
  if (!weapon.group) return null;
  const x = own(c.cls), text = (c.training || '').toLowerCase(), says = t => new RegExp(`\\b${t}s?\\b`).test(text), name = weapon.name.toLowerCase();
  if (x?.weapons.includes(weapon.group) || x?.weapons.includes(name) || says(weapon.group + '(?! arts)') || says(name)) return true;
  return x || says('simple') || says('martial(?! arts)') || NAMES.some(says) ? false : null;
}
const WORN = { light: /all|light/, medium: /all|medium/, heavy: /all/ };
export const knowsArmor = (k, group) => { const x = own(k); return !x || !group || WORN[group].test(x.armor); };
export const startArmor = k => (k === 'Barbarian' ? 'barbarian' : k === 'Monk' ? 'monk' : 'none');
