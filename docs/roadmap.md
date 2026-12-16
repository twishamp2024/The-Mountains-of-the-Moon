# Roadmap and Checklist

Last updated: 2026-12-16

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
- [ ] Rain, storm, dust, mist and ash seen in play

### Player and cameras
- [x] Walk, sprint, jump, crouch, swim, climb (unit tests and browser)
- [x] Collision with walls, platforms and region edge
- [x] First and third person, switching without changing position
- [ ] Camera collision reviewed in tight places

### Systems
- [x] Inventory limits, survival rules, save round trip, damaged-save recovery (unit tests)
- [ ] Camping, cooking, sleep and night visitors in play
- [ ] Rifle, field glass, fishing in play
- [ ] Map, journal, satchel, settings and save screens reviewed
- [ ] Collapse and recovery

### Story and regions
- [x] Savanna: every beat completes in the automatic playthrough
- [x] Finishing the last built region returns to the title instead of restarting it
- [ ] Journey South (next; source passages read, nothing written)
- [ ] Richtersveld
- [ ] Lost Diamond Mine
- [ ] Kalahari and Chimanimani
- [ ] Epilogue and credits
