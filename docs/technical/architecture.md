# Technical Architecture

## Stack

| Choice | Why |
|---|---|
| TypeScript (strict) | The game is large and data-driven. Types catch broken story and item references at build time. |
| Three.js | Mature WebGL2 renderer. It gives us buffers, skinning, instancing and shadows while every asset stays our own code. The only runtime dependency. |
| Vite | Fast dev server and a static production build. |
| Vitest | Tests simulation and generation code in Node, with no GPU needed. |

No physics engine, UI framework, post-processing library or asset loader. Heightfield and distance-field collision cover what the game needs.

## Layers

| Folder | Responsibility | May depend on |
|---|---|---|
| `src/core` | Maths, noise, random numbers, input, settings, events | nothing |
| `src/gen` | Procedural assets: mesh builder, people, animals, plants, buildings, props | core |
| `src/world` | Terrain, sky, weather, water, clock, scatter, collision, cave | core, gen |
| `src/entities` | Player, camera, wildlife, people | core, gen, world |
| `src/systems` | Survival, inventory, items, interaction, camping, saving | core, world |
| `src/audio` | Synthesised sound and music | core |
| `src/story` | Story runner and shared helpers | all of the above |
| `src/regions` | One file per region: terrain, placement, wildlife, story beats | all of the above |
| `src/ui` | HUD, menus, journal, map, dialogue | core, systems |
| `src/Game.ts` | Wires systems together and owns the mode and main loop | everything |

## Key decisions

**Regions are separate maps.** Each loads on its own and frees its GPU memory when left. This keeps memory bounded and lets each place be designed by hand.

**One world clock.** `WorldClock` is the only source of time. Sun, temperature, wildlife, survival and sleep all read it. One game day lasts 24 real minutes, so one game hour is one minute. A night is long enough to matter (about ten minutes) and can be slept through. A full water bottle lasts about half a day of walking. The value is `DAY_SECONDS` in `src/core/config.ts`.

**One mesh builder.** Every asset is built through `MeshBuilder`, which writes flat-coloured triangles. Its main tool is the loft: a skin stretched over a series of rings. Limbs, trunks, torsos and necks all use it, which avoids a "stacked primitives" look.

**Characters are single skinned meshes.** Each person or animal costs one draw call. Animation is mathematical: poses are computed every frame and blended.

**Vegetation is instanced.** Plants are binned into a grid, and only those near the player are uploaded. Grass is generated in a patch that follows the player.

**The cave has two heightfields.** The mine is a floor heightfield and a matching ceiling heightfield. Where the two meet there is a wall. The floor reuses the normal terrain, movement and camera code, and `World.ceiling(x, z)` gives the roof height. An earlier plan used a distance field with surface nets; it was dropped because it would have needed separate movement and camera code for one region.

**Story is a list of beats.** Each beat is an async function. Saves store the beat's name, and loading restarts that beat, so a save can never land mid-script.

**Fog is the colour of the sky.** Three.js fog is one flat colour and is applied after tone mapping, so distant hills stood out as pale cut-outs. The sky's colours live in shared uniforms (`air` in `src/gen/materials.ts`), and `airy()` makes every material fade to the sky colour in its own direction. Mountains beyond the map use `distant()`, which puts their feet in haze and hides them in thick weather.

**Places to stand.** `World.floor(x, z, y)` is the ground or any platform within a step of `y`. Player, people and camera all use it. `World.ceiling` and `addRoof` do the same for what is overhead.

**Needs are kept fair in story skips.** `Story.timelapse` runs the real clock, so hunger and thirst run too. While Alvarez is in company they are not allowed to fall far, because the player cannot act.

**Night is dark but never blind.** Ambient light at night has a floor (`_gloam` in `src/world/Sky.ts`), because cloud would otherwise take it to black. Twilight takes over as the moon sets, so it does not get darker just before dawn. Caves are separate: `Sky.dark` still needs a torch.

**Leaving a region frees everything in it.** `World.dispose()` runs the listed disposers, then walks whatever is left in the region's group. New props do not need their own clean-up unless they own a material or texture.

## Testing

`npm test` covers the clock, survival, saves, movement and every region: the chain of regions reaches the end, beat names are unique, starting places are dry, and the ground is the same each time it is generated.

Opening the game with `#test` adds tools to the page (`src/dev/debug.ts`). `__play('savanna')` starts a stand-in player (`src/dev/bot.ts`) who presses real keys, finds a way around walls and cliffs, and eats and drinks only from the satchel. It logs each beat, and reports where it got stuck or ran out. Run it after changing terrain, placement or a story script.

To check for leaks, enter every region twice and compare `__game.renderer.info.memory`. To check sound without hearing it, give `AudioEngine` an `OfflineAudioContext` and read the peak of the result. To try WebKit without Safari, open the page in a small `WKWebView` window. WebKit refuses some ports, 4190 among them.

## Coordinates

Metres. North is -Z, east is +X. A heading of 0 faces +Z, and direction = (sin h, 0, cos h).
