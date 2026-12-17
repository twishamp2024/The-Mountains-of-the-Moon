# Roadmap and Checklist

Last updated: 2026-12-17

## Assessment at the start

- **Code:** none. The project held `CLAUDE.md`, the translation and the approved `docs/game-design/story.md`.
- **Git:** not initialised, with no remote.
- **Graphify:** installed, with no existing graph. `graphify update .` rebuilds the code graph without a language model.
- **Stack:** not chosen. See [architecture.md](technical/architecture.md).

## Risks

| Risk | Mitigation |
|---|---|
| Code-generated characters look crude | Loft-based modelling, real proportions, one shared palette, and screenshot review |
| Frame rate on modest hardware | Instancing, terrain detail levels, one shadow light, quality presets |
| Story scripts break when reloaded | Saves restart a named beat; an automated run plays every beat |
| The story is long | Regions share systems, so each adds mostly placement and script |
| Synthesised audio sounds harsh | Filtered noise, low volumes, distance falloff |
| Browser storage is lost or corrupt | Versioned, validated saves with a backup copy |

## Milestones

1. **Foundation:** build, loop, terrain, sky, clock, mesh builder
2. **Player:** Shankar, movement, collision, both cameras
3. **Savanna:** first region with wildlife and interaction
4. **Systems:** inventory, survival, weather, camping
5. **Narrative:** story runner, dialogue, journal, region 1 story
6. **Remaining regions:** Journey South, Richtersveld, mine, Kalahari and Chimanimani
7. **Complete game:** full story path, ending, save reliability
8. **Polish:** performance, audio, balance, visual consistency

## Checklist

A box is ticked only after the feature has been tested.


### Foundation
- [x] Build, type checking and unit tests
- [x] Region loading and disposal (savanna loads in under one second on the development Mac)
- [x] Continuous world clock, one real minute per game hour
- [x] Day, dusk, moonlight, stars
- [x] Rain, storm, dust, mist and ash seen in play

### Player and cameras
- [x] Walk, sprint, jump, crouch, swim, climb (unit tests and browser)
- [x] Collision with walls, platforms and region edge
- [x] First and third person, switching without changing position
- [x] Camera collision in tight places (station hut, mine and Gatti's cave, 72 directions each)

### Systems
- [x] Inventory limits, survival rules, save round trip, damaged-save recovery (unit tests)
- [x] Camping, cooking, sleep and night visitors in play
- [x] Rifle, field glass, fishing in play
- [x] Map, journal, satchel, settings and save screens reviewed
- [x] Key rebinding and the three quality levels
- [x] Collapse and recovery

### Story and regions
- [x] Savanna
- [x] Journey South
- [x] Richtersveld
- [x] Lost Diamond Mine
- [x] Kalahari and Chimanimani
- [x] Salisbury, the voyage home and credits
- [x] The whole game in one run, first beat to credits, with real key presses (2026-12-17: about 69 minutes, going straight to each goal with speech skipped)

### Measured on 18 December 2026
- [x] Memory stays level over three laps of all six regions, and through the ending and a new game
- [x] Every sound rendered and measured: the loudest mix peaks at -0.4 dB with no clipping
- [x] Ten heavy scenes at three quality levels, 1280x720 at double pixel density on an Apple M4: a typical frame takes 2 to 11 ms
- [x] All regions, saving, movement and sound run without errors in WebKit, the engine inside Safari; the built game starts there too
- [x] Ground brightness measured through the night in clear weather and rain, so no hour is too dark to walk

### Not yet done
- [ ] Played from start to finish by a person, for pacing, difficulty and feel
- [ ] Sound and music judged by ear
- [ ] Frame rate on modest hardware (measured only on an Apple M4)
- [ ] Played in the Safari app itself, and in Firefox (not installed on the development machine)
- [ ] Touch and gamepad controls (not planned)
