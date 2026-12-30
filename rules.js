// Everything about the game system lives in this file.
//   STANDARD  the starting rules of a new game (2014 5e). Each campaign or one-shot gets its
//             own copy, which the DM changes on the Rules tab.
//   HOUSE     permanent house rules. They apply in every game and can't be switched off there.
//   WEAPONS   2014 5e weapon stats, each with its 2024 5e mastery.
// Classes and backgrounds are in classes.js.

export const STANDARD = {
  abilities: [
    ['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'],
    ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma'],
  ].map(([id, name]) => ({ id, name })),
  skills: [
    ['acrobatics', 'Acrobatics', 'dex'], ['animal', 'Animal Handling', 'wis'], ['arcana', 'Arcana', 'int'],
    ['athletics', 'Athletics', 'str'], ['deception', 'Deception', 'cha'], ['history', 'History', 'int'],
    ['insight', 'Insight', 'wis'], ['intimidation', 'Intimidation', 'cha'], ['investigation', 'Investigation', 'int'],
    ['medicine', 'Medicine', 'wis'], ['nature', 'Nature', 'int'], ['perception', 'Perception', 'wis'],
    ['performance', 'Performance', 'cha'], ['persuasion', 'Persuasion', 'cha'], ['religion', 'Religion', 'int'],
    ['sleight', 'Sleight of Hand', 'dex'], ['stealth', 'Stealth', 'dex'], ['survival', 'Survival', 'wis'],
  ].map(([id, name, ability]) => ({ id, name, ability })),
  actions: [
    { id: 'action', name: 'Action', max: 1 },
    { id: 'bonus', name: 'Bonus action', max: 1 },
    { id: 'reaction', name: 'Reaction', max: 1 },
    { id: 'move', name: 'Movement', max: 1 },
  ],
  mods: [],       // {id,label,target,value}: a bonus or penalty for the whole party
  texts: [],      // {id,title,text}: rules in words, shown to every player
  weapons: [],    // extra weapons, same shape as WEAPONS
  armors: [],     // extra armor, same shape as ARMORS
  masteries: [],  // extra masteries {id,name,text}
  prof: 'standard',        // standard | none
  monsterHealth: 'words',  // words | exact | hidden
  backgroundSkills: '2',   // how many skills a new character gets from a background, '0' to '6'
};

export const HOUSE = [
  { id: 'mastery', title: 'Weapon mastery', text: 'If you are proficient with a weapon, you can use its 2024 mastery property on every attack.' },
  { id: 'potions', title: 'Potions', text: 'Drinking a potion is a bonus action. Throwing one is an action, and it still takes effect on whoever it hits.' },
];
export const POTION_COST = { drink: 'bonus', throw: 'action' };

// {mod} and {dc} are filled in with the character's own numbers.
export const MASTERIES = [
  { id: 'cleave', name: 'Cleave', text: 'Hit with a melee attack: attack a second creature within 5 ft of the first and in your reach. That hit deals weapon damage without your ability modifier. Once per turn.' },
  { id: 'graze', name: 'Graze', text: 'Miss: the target still takes {mod} damage.' },
  { id: 'nick', name: 'Nick', text: 'Make the extra attack for fighting with two Light weapons as part of your Attack action, not as a bonus action. Once per turn.' },
  { id: 'push', name: 'Push', text: 'Hit: push a Large or smaller target 10 ft straight away from you.' },
  { id: 'sap', name: 'Sap', text: 'Hit: the target has disadvantage on its next attack before your next turn starts.' },
  { id: 'slow', name: 'Slow', text: 'Hit and deal damage: the target is 10 ft slower until your next turn starts. Does not stack.' },
  { id: 'topple', name: 'Topple', text: 'Hit: the target makes a DC {dc} Constitution save or falls prone.' },
  { id: 'vex', name: 'Vex', text: 'Hit and deal damage: you have advantage on your next attack against that target before the end of your next turn.' },
];

export const WEAPONS = `Club|1d4|bludgeoning|str|Light||slow
Dagger|1d4|piercing|finesse|Finesse, light, thrown|20/60|nick
Greatclub|1d8|bludgeoning|str|Two-handed||push
Handaxe|1d6|slashing|str|Light, thrown|20/60|vex
Javelin|1d6|piercing|str|Thrown|30/120|slow
Light hammer|1d4|bludgeoning|str|Light, thrown|20/60|nick
Mace|1d6|bludgeoning|str|||sap
Quarterstaff|1d6|bludgeoning|str|Versatile 1d8||topple
Sickle|1d4|slashing|str|Light||nick
Spear|1d6|piercing|str|Thrown, versatile 1d8|20/60|sap
Light crossbow|1d8|piercing|dex|Loading, two-handed|80/320|slow
Dart|1d4|piercing|finesse|Finesse, thrown|20/60|vex
Shortbow|1d6|piercing|dex|Two-handed|80/320|vex
Sling|1d4|bludgeoning|dex||30/120|slow
Battleaxe|1d8|slashing|str|Versatile 1d10||topple
Flail|1d8|bludgeoning|str|||sap
Glaive|1d10|slashing|str|Heavy, reach, two-handed||graze
Greataxe|1d12|slashing|str|Heavy, two-handed||cleave
Greatsword|2d6|slashing|str|Heavy, two-handed||graze
Halberd|1d10|slashing|str|Heavy, reach, two-handed||cleave
Lance|1d12|piercing|str|Reach, special||topple
Longsword|1d8|slashing|str|Versatile 1d10||sap
Maul|2d6|bludgeoning|str|Heavy, two-handed||topple
Morningstar|1d8|piercing|str|||sap
Pike|1d10|piercing|str|Heavy, reach, two-handed||push
Rapier|1d8|piercing|finesse|Finesse||vex
Scimitar|1d6|slashing|finesse|Finesse, light||nick
Shortsword|1d6|piercing|finesse|Finesse, light||vex
Trident|1d6|piercing|str|Thrown, versatile 1d8|20/60|topple
War pick|1d8|piercing|str|||sap
Warhammer|1d8|bludgeoning|str|Versatile 1d10||push
Whip|1d4|slashing|finesse|Finesse, reach||slow
Blowgun|1|piercing|dex|Loading|25/100|vex
Hand crossbow|1d6|piercing|dex|Light, loading|30/120|vex
Heavy crossbow|1d10|piercing|dex|Heavy, loading, two-handed|100/400|push
Longbow|1d8|piercing|dex|Heavy, two-handed|150/600|slow`.split('\n').map((l, i) => {
  const [name, damage, type, ability, props, range, mastery] = l.split('|');
  return { name, damage, type, ability, props, range, mastery, group: i < 14 ? 'simple' : 'martial' };
});

// Armor class = base + Dexterity (dex: 'all', 'two' for at most +2, or 'none') + the ability in plus, if any.
export const ARMORS = [
  { id: 'none', name: 'No armor', base: 10, dex: 'all' },
  { id: 'padded', name: 'Padded', base: 11, dex: 'all', group: 'light', noisy: true },
  { id: 'leather', name: 'Leather', base: 11, dex: 'all', group: 'light' },
  { id: 'studded', name: 'Studded leather', base: 12, dex: 'all', group: 'light' },
  { id: 'hide', name: 'Hide', base: 12, dex: 'two', group: 'medium' },
  { id: 'chainshirt', name: 'Chain shirt', base: 13, dex: 'two', group: 'medium' },
  { id: 'scale', name: 'Scale mail', base: 14, dex: 'two', group: 'medium', noisy: true },
  { id: 'breastplate', name: 'Breastplate', base: 14, dex: 'two', group: 'medium' },
  { id: 'halfplate', name: 'Half plate', base: 15, dex: 'two', group: 'medium', noisy: true },
  { id: 'ring', name: 'Ring mail', base: 14, dex: 'none', group: 'heavy', noisy: true },
  { id: 'chainmail', name: 'Chain mail', base: 16, dex: 'none', group: 'heavy', noisy: true, str: 13 },
  { id: 'splint', name: 'Splint', base: 17, dex: 'none', group: 'heavy', noisy: true, str: 15 },
  { id: 'plate', name: 'Plate', base: 18, dex: 'none', group: 'heavy', noisy: true, str: 15 },
  { id: 'barbarian', name: 'Barbarian, unarmored', base: 10, dex: 'all', plus: 'con' },
  { id: 'monk', name: 'Monk, unarmored', base: 10, dex: 'all', plus: 'wis', noShield: true },
  { id: 'mage', name: 'Mage Armor spell', base: 13, dex: 'all' },
  { id: 'draconic', name: 'Draconic sorcerer', base: 13, dex: 'all' },
];
export const SHIELD = 2;

export const POINT_BUY = { points: 27, min: 8, max: 15, cost: { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }, spread: [15, 14, 13, 12, 10, 8] };
export const CONDITIONS = ['Blinded', 'Charmed', 'Concentrating', 'Deafened', 'Frightened', 'Grappled', 'Incapacitated',
  'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious'];
