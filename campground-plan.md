# Plan: from walled garden to a camp in a forest clearing

Goal: the scene reads as a campground in a forest clearing with abandoned ruins, not an enclosed Greek garden.

## Status

Every unit is done on `camp/clearing`. The boxes below are not ticked. The commits are the record:

| unit | commit |
|---|---|
| 0 | `d8a0e9c` |
| 1 | `2d05761` |
| 2 | `4d914b1` |
| 6 | `9cd721a` |
| 3 | `22148d9` |
| 4 | `391b865` |
| 5 | `6a69289`, `0af1589` |
| 7 | `da999e7` |
| 8 | `78eaf61` |
| 9 | `ccd9c7e`, `8c35cb8` |
| 11 | `b5e27ff` |
| review fixes | `fc17f73` |
| moves and benches, after the first review | `20b3eb4`, `7ed0d64` |
| 10 | `bee9fd9` (briefs), `c4097a6` (bench), the tent and ruins commit after it |
| bench draw order | `9d65d94` |
| 11, again | the last commit |

What landed differently from the text below:

- After the first review the tent moved to `(12, 4.75)`, the hammock to `(3, 7)` and the well to `(16.2, 21)`, from a mockup. The log seats became log benches, from a photo.
- A gap in a wall is the marker `'gap'` in the side's wear list. `WALL_SPRITE` in `src/garden/art.ts` maps a wear to its sprite.
- The prose calls the 24 by 24 square "the camp". "The clearing" is the meadow round it, because the code already used that name.
- The crate and the basket did not move. They already sit beside the tent.
- Unit 10 wired all three slices. None was held back. Each bench draws as eight slices that sort apart.

## What changes

- The front walls go. The clearing opens onto the meadow and the wood.
- The back walls stay and break down toward their far ends.
- The fountain and the patio go, with their ground art and props.
- The bonfire moves to the centre and gets two log seats.
- The lounge chairs become a picnic blanket.
- A tent stands toward the top right.

The objects that link to pages stay as they are. Hermes, the Antikythera mechanism, the Roman doorway and the statues read as relics of the ruins.

## Units, in landing order

The repo has no remote, so a unit is one commit, or a short run of commits, on a new branch `camp/clearing` cut from `style/refs`. Every unit rebuilds `src/renderers/pixel/art.generated.ts` and `public/art/pixel/`, so the units land one after another on that branch. Only the image-generation runs in unit 10 can run side by side, because each writes to its own work folder outside the repo.

| id | unit | depends on | changes an interaction |
|---|---|---|---|
| 0 | Baseline | none | no |
| 1 | Remove the fountain | 0 | yes, it drops two |
| 2 | Remove the patio | 1 | yes, it drops one |
| 3 | Remove the front walls | 2 | no |
| 4 | Move the bonfire to the centre | 1 | no |
| 5 | Log seats round the fire | 4 | yes, it blocks ground |
| 6 | Remove the lounge, with no replacement for now (lands right after unit 2) | 2 | yes, it drops one |
| 7 | Tent | 2, 4 | yes, it adds one |
| 8 | Broken wall ends | 3 | no |
| 9 | Props and naming | 5 to 8 | no |
| 10 | Image-generation finish | 5 to 8, and your go on the spend | no |
| 11 | Final screenshots | 10 | no |

Units 5 to 8 land each new sprite as a code sketch, the way `art/imagegen/README.md` describes. The scene is complete and checkable after unit 9 without any paid step. Unit 10 swaps the sketches for finished pictures.

## Where you review

The owner runs units 0 to 9 without a pause and commits each one. You review once after unit 9: the day, night and snow screenshots, and the interactions that units 1, 2, 5, 6 and 7 changed. Nothing merges into `style/refs` or `main` before that review, and unit 10 spends nothing before it. You review the looks again after unit 10.

## Checks every unit runs

- [ ] Unit: `pnpm test` and `pnpm check` pass.
- [ ] Art: `node scripts/pixel/build-art.mjs`, then `diff -rq public/art/pixel <copy from the unit before>` lists only the files the unit means to change.
- [ ] Build: `pnpm build` passes. It fails if a registry `href` has no page.
- [ ] Live: serve the build with `pnpm preview --port 4401`. Then `node scripts/pixel/verify-drag.mjs screenshots/pixel 4401` prints no `FAIL` line, and `ONLY=day-clear,night-clear,day-snow node scripts/pixel/screenshots.mjs screenshots/pixel 4401` writes the three shots. Each unit names what to look for in them.
- [ ] Size: the build cuts `ground.png` and `ground-snow.png` to 256 colours without a warning, so a count of 256 means colours were merged. The baseline at `style/refs` is 128 colours and 823,333 bytes for `ground.png`, and 56 colours for `ground-snow.png`. A unit fails if either file reaches 256 colours, or if `ground.png` rises above 160. Count them with:

  ```sh
  python3 -c "import sys,struct;d=open(sys.argv[1],'rb').read();i=d.index(b'PLTE');print(struct.unpack('>I',d[i-4:i])[0]//3)" public/art/pixel/ground.png
  ```

- [ ] Docs: a unit that removes or adds a feature, sprite or clip updates the lists and counts in `README.md` and `art/imagegen/README.md` in the same commit.

## Unit 0: baseline

- [ ] Cut `camp/clearing` from `style/refs`.
- [ ] Copy `public/art/pixel` to a scratch folder for the first `diff -rq`.
- [ ] Rerun `screenshots.mjs` and `verify-drag.mjs` and commit the screenshots. The committed ones say Athens and have no well.
- [ ] Result: every later screenshot diff shows only that unit's change.

## Unit 1: remove the fountain

Files: `src/garden/world.ts`, `definition.ts`, `definition.test.ts`, `session.test.ts`, `art/pixel/features.mjs`, `objects.mjs`, `ground.mjs`, `art/sprites/fountain-*.png`, `art/imagegen/briefs.mjs`, `art/imagegen/water/` (fountain files only), `src/renderers/pixel/markup.ts`, `src/pages/pixel/index.astro`, `scripts/pixel/verify-drag.mjs`.

- [ ] Delete the `fountain` feature and its two lights.
- [ ] Delete `'splash'` from `FeatureReaction`.
- [ ] Delete the `fountain` rules of `blogs` (`scatter`) and `gql-tools` (`spin`), per decision 2.
- [ ] Delete the `scatter` and `spin` clips, their sketches and their strips.
- [ ] Delete the `FOUNTAIN` constant and `mosaic` from `ground.mjs`. Lawn takes the plaza's place.
- [ ] Delete the two lanterns from `index.astro`, the `lantern` sprite, and `shining.fountain`.
- [ ] Move the `session.test.ts` cases that use the fountain onto features that stay. The no-rule nudge and the `prism` alias cases keep their assertions.
- [ ] Live: the centre is lawn by day, by night and in snow. No light pool shines there at night.
- [ ] Live: a visitor's saved `{kind:'docked', feature:'fountain'}` sends that object home. `session.test.ts` already covers an unknown feature.

## Unit 2: remove the patio

Files: `world.ts`, `definition.ts`, tests, `features.mjs`, `objects.mjs`, `ground.mjs` if it paints round the patio, `art/sprites/patio-*.png`, `art/imagegen/seats/` (patio files only), `briefs.mjs`, `verify-drag.mjs`.

- [ ] Delete the `patio` feature and Hermes's `serve` rule, clip, sketch and strip.
- [ ] Live: the right side is lawn. Hermes still warms at the fire at night and still refuses the pond.

## Unit 3: remove the front walls

Files: `world.ts`, `art/pixel/scenery.mjs`, `ground.mjs`, `scripts/pixel/build-art.mjs`, `index.astro`, `pixel.css`, `art/imagegen/walls/raw/balustrade*.png`, `README.md` (the `--layer` lines).

- [ ] Delete the two `'front'` sides from `world.walls`, and delete `layer` from `WallSegment`, because every wall left is a back wall.
- [ ] Delete the `balustrade` sketch, its extras entry and its held-back raw pictures.
- [ ] In `ground.mjs`, paint the stone kerb and the flower bed along the two back edges only (`Math.min(u, v)`). The tended bed stays under the back walls until unit 8 ends it where the wall falls. Say so if you want it gone everywhere.
- [ ] Delete the props that stood on and past the front walls. Along the `v = 24` edge: the pots at `(6.5, 23.2)` and `(17.5, 23.2)`, the basket at `(8.0, 23.35)` and the pots at `(15.4, 25.3)`. Past the `u = 24` edge: the crate at `(25.3, 9.6)`, the amphora at `(25.6, 10.3)` and the urn at `(25.2, 19.6)`. Both cypresses, at `(23.2, 0.8)` and `(0.8, 23.2)`.
- [ ] Keep the props inside the `u = 24` edge for unit 9: the crate at `(23.0, 7.3)`, the basket at `(23.25, 8.0)` and the amphora at `(23.25, 16.4)`.
- [ ] Keep `world.courtyard` as it is. Objects stay inside the same square, so saved positions stay legal.
- [ ] Live: no seam, kerb or colour step shows where the lawn meets the meadow, by day and in snow. The front shrubs and the front wood still draw in front of the pieces.

## Unit 4: move the bonfire to the centre

Files: `world.ts`, `verify-drag.mjs` if it names the old spot, object homes in `definition.ts` if one collides.

- [ ] Move the `bonfire` polygon, dock and light from `(17, 18)` to `(12, 12)`.
- [ ] Result: the fire apron follows. A scratch build with the fire at `(12, 12)` passed the apron's size and limit checks (measured). The dry grass patch follows too, because `dryField` in `ground.mjs` is keyed to the fire's centre (inferred from the code, not yet seen).
- [ ] Live: the apron sits under the stone ring, and the glow sits on the fire at night. In snow the thawed ring sits round the stones.
- [ ] Live: the man, Hermes and the radio docked at the fire stand clear of the well at `(11, 7)`.

## Unit 5: log seats round the fire

Files: `world.ts`, `definition.ts` (`compileScene`), `art.ts` (`SCENERY`, so `checkArtSet` requires the sprite), `space.ts` only if `Ground` needs it, `scenery.mjs`, `index.astro`, tests.

- [ ] Data shape: `world.obstacles`, a list of `{ sprite, at, polygon }`. `compileScene` adds each polygon to `ground.blocked`. The renderer draws each one as scenery. A drop on a log lands on the nearest legal ground.
- [ ] Sketch a `log` sprite: a split log on its side, about 2 tiles long, mirrored for the other axis.
- [ ] Place two logs about 1.8 tiles from the fire, on its back left and back right. The docked poses stand at the front and sides: the man at `+u`, Hermes at `+v`, the radio at `-u` inside the log's arc.
- [ ] Test: a point on a log is not legal ground, and a drop there lands beside it.
- [ ] Live: nothing docked at the fire overlaps a log, by day and by night.

## Unit 6: remove the lounge

Decision 1: no replacement for now. This unit lands with the other removals, after unit 2.

Files: `world.ts`, `definition.ts`, tests, `features.mjs`, `objects.mjs`, `art/sprites/lounge-*.png`, `art/sprites/man-sunbathe.png`, `art/imagegen/seats/` (lounge files), `art/imagegen/raw/man-sunbathe*.png`, `briefs.mjs`, `verify-drag.mjs`.

- [ ] Delete the `lounge` feature and the man's `sunbathe` rule, clip, sketch and strip.
- [ ] Delete `'wobble'` from `FeatureReaction`, because nothing else uses it after unit 2.
- [ ] Move the `session.test.ts` case for the `when` gate onto a rule that stays, such as the man at the bonfire at night.
- [ ] A saved dock on `lounge` sends the man home. That is the tested fallback.
- [ ] Live: the lower left is lawn. The man still naps in the hammock and warms at the fire at night.

## Unit 7: tent

Depends on decision 3. Files: `world.ts`, `definition.ts`, tests, `features.mjs`, `objects.mjs`, `markup.ts`, `verify-drag.mjs`.

- [ ] Add the `tent` feature near `(20, 5.5)`, right of the hammock, with a footprint of about 3 by 3 tiles. Tune the spot by screenshot.
- [ ] Reaction `sway`: the canvas ripples. One warm steady light inside at night, with a radius that `POOL_RADII` in `build-art.mjs` already has (0.75, 1, 2 or 4).
- [ ] Add the man's rule `tent: { clip: 'sleep', settle: 'dock', when: 'night' }`. The clip shows his boots at the door.
- [ ] Move the book's home if the tent covers `(21.5, 2)`.
- [ ] Live: the tent stands clear of the hammock and the back wall. Its glow sits inside it at night. The man docks there at night and lands beside it by day.

## Unit 8: broken wall ends

Files: `world.ts`, `scenery.mjs`, `ground.mjs`, `index.astro`, `art.ts` (`SCENERY`), tests.

- [ ] Data shape: `WallSegment` gains `wear: 'whole' | 'worn' | 'broken' | 'rubble'`. Each side is authored as a list of 12 values from the tree corner outward, for example eight `whole` with a `worn` one among them, then `broken`, `rubble`, a gap, and a last `rubble`.
- [ ] Sketch three sprites on the wall's frame and pivot: `wallWorn` (missing cap tiles, cracks, ivy), `wallBroken` (full height at its near end, stepping down to knee height), `wallRubble` (a low pile of fallen blocks). Mirroring makes each one fall away from the tree corner on both sides.
- [ ] The kerb and flower bed stop where the wall is `rubble` or gone, with a ragged end.
- [ ] Live: every join between neighbours is clean, on both sides and at both ends. The statues, the urn and the doorway still stand against whole wall, or move.
- [ ] Live: the wood shows through the gaps, and no painted tree is cut along the old wall line.

## Unit 9: props and naming

Files: `index.astro`, `scenery.mjs`, `README.md`, `design.md`, `art/imagegen/README.md`, `package.json` (`name`).

- [ ] Stay against the ruins: the statues at `(7.6, 0.85)`, `(0.85, 7.4)` and `(15.4, 0.85)`, the urn at `(12.4, 0.95)`, and the amphorae at `(0.85, 17.8)` and `(1.15, 18.25)`.
- [ ] Move beside the tent: the crate at `(23.0, 7.3)` and the basket at `(23.25, 8.0)`.
- [ ] Delete: the pots at `(0.95, 11.6)` and the amphora at `(23.25, 16.4)`. Delete the `pots` and `cypress` sprites, which nothing uses after this.
- [ ] Naming: "walled garden" and "courtyard" become "the camp" and "the clearing" in the READMEs and `design.md`. Code identifiers, `/pixel/` and the `garden:v2` storage keys do not change.

## Unit 10: image-generation finish

Depends on decision 4. One delegated `gpt-6.2-sol` run per slice, with briefs written by `art/imagegen/briefs.mjs` while the sprites are still sketches.

- [ ] Slice `camp`: `log`.
- [ ] Slice `tent`: `tent` with `idle` and `sway`, and the man's `sleep`.
- [ ] Slice `ruins`: `wallWorn`, `wallBroken`, `wallRubble`, under the modular-piece rules. The brief has the model composite the pieces beside the accepted `wall` and check every join.
- [ ] Check each slice with `check.mjs` and `frames.mjs`, wire it with `fromStrips`, and look at it in the scene by day and by night.
- [ ] A sprite that does not sit stays a sketch.

## Unit 11: final screenshots

- [ ] Rerun `screenshots.mjs` and `verify-drag.mjs` and commit the screenshots.

## Decisions, settled

1. **Lounge chairs.** Removed with no replacement for now.
2. **The interactions that lose their feature.** Dropped: the papers' `scatter`, the mechanism's `spin`, Hermes's `serve` and the man's `sunbathe`. The mechanism docks nowhere.
3. **The tent.** An interactive feature where the man sleeps at night.
4. **Image-generation spend.** Sketches land through unit 9. Unit 10 runs only on a separate go.

## Not proven yet

- The lawn meets the meadow without a seam once the kerb is gone. Unit 3 checks it by screenshot.
- The wood behind the walls looks right through a gap. It was painted to be seen over the wall top. Unit 8 checks it.
- The model can draw a wall piece that steps down and still joins its neighbours. The balustrade's corner piece failed that way and was held back.
