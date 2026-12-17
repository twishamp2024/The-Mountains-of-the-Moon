# The Mountains of the Moon

![Title screen: a snow-capped mountain above a forest of bamboo at night](docs/images/title.jpg)

A low-poly adventure for the browser, adapted from *Chander Pahar* by Bibhutibhushan Bandyopadhyay.

It is 1910. Shankar, a young man from Bengal, leaves a clerk's stool at a jute mill for a post on the Uganda Railway, in open lion country. Then he meets Diego Alvarez, an old prospector with a map, and walks south to look for a mountain that nobody has properly charted.

Explore on foot, read the land, make camp before dark, and keep enough water in the bottle. Most animals only want to be left alone.

| | |
|---|---|
| ![Dusk on the savanna beside a baobab](docs/images/savanna.jpg) | ![Morning in the Richtersveld rainforest](docs/images/richtersveld.jpg) |
| ![A torch beam on the wall of the cave](docs/images/cave.jpg) | ![Sunrise over the Kalahari](docs/images/kalahari.jpg) |

Every landscape, animal, person, sound and note of music is made by code. There are no imported models, pictures or recordings.

**Jump to:** [For players](#for-players) · [For developers](#for-developers)

---

## For players

### Start the game

There is no download or hosted version yet, so you run it from this folder. You need [Node.js](https://nodejs.org) 22 (22.12 or later) or 24, a keyboard and a mouse.

```bash
git clone https://github.com/twishamp2024/The-Mountains-of-the-Moon.git
cd The-Mountains-of-the-Moon
npm install
npm run dev
```

Open <http://localhost:5178> and choose **New journey**. Click the game once if the mouse does not turn the view.

### Controls

Every key can be changed under **Settings**.

| Action | Key | Action | Key |
|---|---|---|---|
| Move | W A S D | Use, talk, pick up | E |
| Look | Mouse | Satchel | Tab |
| Sprint | Shift | Journal | J |
| Walk slowly | Alt | Map | M |
| Crouch | C | Torch | F |
| Jump, swim up | Space | Field glass | Hold G |
| Climb | Walk into a steep slope | Make a fire or camp | B |
| First or third person | V | Ready the rifle | Q |
| Camera distance | Mouse wheel | Aim, fire | Right, then left button |
| Next line of speech | Click or Enter | Reload | R |
| Pause | Esc | | |

### Staying alive

The four dials at the bottom left are health, water, food and rest.

- **Water comes first.** Fill the bottle whenever you pass a pool or stream. Doubtful water can make you ill, so boil it at a fire.
- **Camp before dark.** A fire, shelter and company all make the night safer. In the open without a fire, something may wake you. Lighting a fire takes two bundles of firewood and a match.
- **Cook your food.** Raw meat and fish are a gamble.
- **Watch your breath on a climb.** When it runs out, you slide back down. Look for a gentler way round.
- **Stand still and look.** Tracks, bones, old camps and oddly shaped hills often mean something.

One hour in the game lasts one real minute.

### Saving

The game saves by itself about once a minute, and there are three slots of your own under **Save** in the pause menu. Loading returns you to the start of the current story scene.

Saves are kept in your browser. Clearing the browser's site data deletes them, and they do not carry over to another browser or computer.

### If something goes wrong

| Problem | Try |
|---|---|
| It runs slowly | Set **Quality** to Low in Settings |
| `npm run dev` says port 5178 is in use | The game is probably already running. Open the address above, or stop the other copy. |
| The mouse does not turn the view | Click the game, or hold the left button and drag |

### What to expect

The whole story can be played, from the railway to the voyage home. An automated player has finished it from start to end, but no person has yet, so the pacing, difficulty and sound may still need work. It has been tested in one Chromium browser on one Mac, not in Safari or Firefox. Touch screens and gamepads are not supported.

The story follows the novel, including its imaginary geography: do not use this game as an atlas. It includes the deaths of people and animals, and you can hunt.

---

## For developers

The game is written in strict TypeScript. [Three.js](https://threejs.org) is the only runtime dependency, with Vite for building and Vitest for tests. There is no physics engine, UI framework or asset loader.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server at <http://localhost:5178> |
| `npm test` | Unit tests, in Node with no GPU |
| `npm run typecheck` | Type check only |
| `npm run build` | Type check, then a production build in `dist/` |
| `npm run preview` | Serve the production build |

`dist/` is a static site with relative paths, so any static host can serve it, even from a subfolder.

### Where things are

| Folder | What is in it |
|---|---|
| `src/Game.ts` | Connects the systems and runs the main loop |
| `src/core` | Settings, input, maths, seeded random numbers |
| `src/gen` | Generators for people, animals, plants and props |
| `src/world` | Terrain, sky, weather, water, clock, collision |
| `src/entities` | Player, camera, people, animals, boat, train |
| `src/systems` | Survival, items, camping, wildlife, rifle, saves |
| `src/story` | Story runner, cast, letters, shared scenes |
| `src/regions` | One file per region: land, placement and story |
| `src/audio` | Synthesised sound and music |
| `src/ui` | HUD, menus and map |
| `src/dev` | Testing tools, left out of the production build |
| `tests` | Unit tests |

### How it fits together

- **Regions** are separate maps, loaded one at a time. Each is a `RegionDef` ([types.ts](src/regions/types.ts)) that names the region after it. The order is savanna, south, richtersveld, mine, kalahari, salisbury.
- **Story** is a list of beats, each one an async function. A save stores the beat's name, and loading restarts that beat.
- **Time** comes only from `WorldClock`. Light, weather, animals, hunger and sleep all read it.
- **Space** is in metres. North is −Z and east is +X.
- **Tunable numbers** such as day length, movement speed and quality levels are in [config.ts](src/core/config.ts).

[architecture.md](docs/technical/architecture.md) gives the reasons behind these choices.

### Testing in the browser

Open <http://localhost:5178/#test> and use the browser console. These tools exist only on the development server.

| Call | What it does |
|---|---|
| `await __go('mine', 'dark')` | Jump to a story beat with sensible supplies |
| `await __at(-40, 60, 300, 17.5)` | In a loaded region, move to x, z, facing (degrees) and hour |
| `await __run(10)` | Run ten seconds of game time as fast as possible |
| `await __play('savanna', undefined, { limit: 6000 })` | A stand-in player presses real keys, for up to 6,000 game seconds, and logs each beat and anywhere it gets stuck |

After changing terrain, placement or a story script, run `__play` on that region. It finds blocked paths that the unit tests cannot. Use a separate browser profile if you care about your own saves, because these tools write to the automatic one.

<http://localhost:5178/gallery.html> shows generated models on their own.

### Contributing

Three rules matter most:

1. **Make every asset in code.** No downloaded models, textures, animations, fonts or sounds.
2. **Keep the low-poly look,** and check changes by eye in the game.
3. **Respect the book.** Record anything invented under "Original additions" in [story.md](docs/game-design/story.md), and portray local people with their own knowledge and agency.

Before committing, run `npm test` and `npm run build`. Commit messages start with `feat:`, `fix:`, `docs:`, `perf:`, `refactor:`, `style:`, `test:` or `chore:`. [CLAUDE.md](CLAUDE.md) has the full project rules.

### More reading

- [Story reference](docs/game-design/story.md): the novel's events, the approved changes and what the game adds. Full of spoilers.
- [Architecture](docs/technical/architecture.md): technical decisions and why they were made.
- [Roadmap](docs/roadmap.md): what has been tested and what has not.

---

## Credits and licence

Adapted from *Chander Pahar* by Bibhutibhushan Bandyopadhyay, first published in 1937. Built with Three.js.

The code is released under the [MIT licence](LICENSE): use, change and share it freely, as long as you keep the copyright notice.
