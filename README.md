# Dungeon Helper

Live party screens for a D&D table. The DM runs the game on a laptop, tablet or phone. Players open a link on their phones, type the room code, and see their own character, turn alerts, roll requests and secret notes. Everyone rolls real dice.

## How it works

- **The site** is static, with no build step. GitHub Pages serves it from `main`.
- **The server** in `server/` runs on Cloudflare Workers with Durable Objects, and fits the free plan. It holds every game, checks every change, saves it straight away, and sends each person only what they may see. Cloudflare publishes it on every push to `main`. It has no address of its own: a Cloudflare Pages project, `gate/`, passes requests to it, so the public address does not show the account name. That address is in `config.js` and in the security policy in `index.html`.
- **Players** need only the room code. **The DM** signs in with one password, which opens all games on any device.

To replace a forgotten DM password, add a secret named `DM_PASSWORD` to the Worker in Cloudflare (Settings, Variables and Secrets). It becomes the password and signs every device out.

If the site moves to another address, add that address to `SITES` in `wrangler.jsonc`.

## Changing the rules

Most changes need no code: each campaign or one-shot has its own copy of the rules on the DM's Rules tab. A new game can copy its rules from another one.

For changes to every new game, edit `rules.js`. It holds the standard 2014 5e rules, the permanent house rules, and the weapon list with 2024 masteries.

| File | What it does |
| --- | --- |
| `rules.js`, `classes.js` | The game system as data: rules, weapons, armor, classes, backgrounds |
| `options.js` | What each class can do with an action, bonus action, reaction and movement, by level |
| `skins.js` | Weapons to pick by theme, one per line, and how the app matches them to a weapon the character is trained with |
| `engine.js` | Every change to a game, the maths, and what each person may see |
| `server/` | The online half: `worker.js` (who may ask for what), `office.js` (DM password, list of games), `game.js` (one game) |
| `link.js`, `store.js`, `codes.js` | The connection to the server, what a device remembers, room codes |
| `dm.js`, `player.js`, `sheet.js`, `create.js`, `ui.js`, `app.js` | The screens |

## Tests

    npm install
    npm test                # rules and secrets
    npm run test:browser    # a DM and seven phones in Chrome, with the server running locally

`vendor/` holds a copy of [Preact with HTM](https://github.com/developit/htm) (MIT and Apache-2.0).
