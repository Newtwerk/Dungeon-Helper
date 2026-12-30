# Dungeon Helper

Live party screens for a D&D table. The DM runs the game on a laptop, tablet or phone. Players open a link on their phones, type the room code, and see their own character, turn alerts, roll requests and secret notes. Everyone rolls real dice.

## How it works

It is a static site with no build step and no server of its own.

- **The DM's device runs the game.** It holds the campaign, checks every change, and sends each phone only what that player may see. Its screen must stay open during play.
- **Phones connect through free public MQTT relays**, listed in `relay.js`. Every message goes through all of them, so one can go down. Messages are end-to-end encrypted. The key comes from the room code, and each phone also agrees its own key with the DM's device, so players can't read each other's notes.
- **Games are saved in the DM's browser.** Use "Back up this game" to save a file, and "Restore a backup" to move to another device.

## Changing the rules

Most changes need no code: each campaign or one-shot has its own copy of the rules on the DM's Rules tab. A new game can copy its rules from another one.

For changes to every new game, edit `rules.js`. It holds the standard 2014 5e rules, the permanent house rules, and the weapon list with 2024 masteries.

| File | What it does |
| --- | --- |
| `rules.js`, `classes.js` | The game system as data: rules, weapons, armor, classes, backgrounds |
| `options.js` | What each class can do with an action, bonus action, reaction and movement, by level |
| `skins.js` | Weapons to pick by theme, one per line, and how the app matches them to a weapon the character is trained with |
| `engine.js` | Every change to a game, the maths, and what each person may see |
| `host.js`, `guest.js` | The DM's side and the player's side of the live link |
| `crypto.js`, `relay.js`, `store.js` | Encryption, relays, saved data |
| `dm.js`, `player.js`, `sheet.js`, `create.js`, `ui.js`, `app.js` | The screens |

## Tests

    npm install
    npm test                # rules and secrets
    npm run test:browser    # a DM and seven phones in Chrome, through a local relay

`vendor/` holds copies of [Preact with HTM](https://github.com/developit/htm) (MIT and Apache-2.0) and [MQTT.js](https://github.com/mqttjs/MQTT.js) (MIT).
