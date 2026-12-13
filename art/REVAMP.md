# Garden art revamp

Use this file as the handoff and the live tracker. Start from the current checkout, read the latest user feedback, and resume open rows before starting new ones. The art at `e290d2d` is the approved starting point.

**P1 r12 verified locally** · The user reopened P1 after seeing r9 and r12 with their scores, and approved it with “r12 is approved”. That approval is an explicit exception to the 8/10 Opus gate for P1 r12 only. All four scores stand, r12's at 7/10, and no fifth review ran. The module is now [amphora.mjs](pixel/amphora.mjs), changed only in its import path. `scenery.mjs` puts it in `extras` directly, not through `fromStrips`, so the old `amphora-idle.png` strip, which stays in `art/sprites/` as a reference source, no longer replaces it and adds no second shadow. r12's own two soft shadows are the only ones. The drawn `amphoraFrame` sketch is gone. The `amphora` helper in `draw.mjs` now has no users and stays, like `cylinder`. The art build changed only `public/art/pixel/amphora-idle.png`, its `url` and `hull` in `art.generated.ts`, and the amphora cell of `art/pixel/preview.png`. The built strip is byte for byte the PNG of the r12 frame, with the same 26×46 frame, pivot [13, 42] and 1000 ms looping `idle` as before. The first scene check found no pipeline defects but one readability issue: the placements in `src/pages/index.astro` sat about 5 px apart across and 12 px apart down, so the farther vase's mouth and handles showed above the nearer one's and the pair read as one vase with three stacked rims ([before, daylight](../screenshots/revamp/P1/garden-day.png); [before, enlarged day, night and snow](../screenshots/revamp/P1/amphora-crops.png)). The old, slimmer vase overlapped the same way but read as two. The orchestrating thread then directed a placement-only fix. The user approved r12 on its own and hasn't seen or approved the new placement. No art changed. The pots moved from (0.85, 17.8) and (1.15, 18.25) to (1.0, 17.6) and (1.05, 18.45), split around the old midpoint. Both stay about a tile off the `v`-side wall and now stand 0.85 tiles apart along it, which puts them 25.6 px apart across and 14.4 px apart down, close to the wall's own slope. Checked all six required views. In the 1920×1080 [daylight](../screenshots/revamp/P1/garden-day-final.png), night and snow views ([enlarged pair](../screenshots/revamp/P1/amphora-final.png)), each pot's rim, both handles and its foot stand clear of the other pot with a few pixels of ground between, and both stand in front of the wall's footing. The byte match and the removed strip shadow show each lays its shadow once. At 390×844 both are outside the frame. `pnpm check` passed with 145 unit and 50 browser tests. Committed as “Integrate the approved P1 r12 amphora and space its two placements apart”.

**H4 verified locally** · The user approved every H4 pose: standing [r3](../screenshots/revamp/H4/r3/man.mjs) as `idle` and `idleSweater`, `sit`, `sitSweater` and `sleep` as drawn, the r5 fireside repaint as `warm` and `warmSweater`, and the Draft 6 hammock repaint as `nap` and `napSweater`, all nine clips from [H4/poses6/man.mjs](../screenshots/revamp/H4/poses6/man.mjs). r7 is unused. The module is now [man.mjs](pixel/man.mjs), changed only in its import paths. `objects.mjs` takes its clips directly, not through `fromStrips`, adds the original fire shadow (79, 106, 15×5) once under `warm` and `warmSweater`, and wraps the raw naps in `withSling`. The repaint reads `man-warm`, `man-warmSweater`, `man-nap` and `man-napSweater` in `art/sprites/`, so those stay. The original `man-idle`, `man-idleSweater`, `man-sit`, `man-sitSweater` and `man-sleep` strips, which nothing reads any more, stay in `art/sprites/` as reference sources, like the book and papers strips. `1151f35` deleted them, and a follow-up commit restored them unchanged, and the art build then wrote no changes. Every built man strip is identical to the approved module with that compositing in every visible pixel, the built `public/art/pixel/man-idle.png` matches the approved r3 render, and the timings are unchanged. Committed in `1151f35`, then `origin/master` was merged in. On the merged tree `pnpm check` passed with 142 unit and 50 browser tests. Checked all six required views, and the man standing in both outfits, on each bench, in the hammock and at the fire in both outfits, and asleep in the tent at night. No defects seen.

**H6 r3 and H2 warm r4 verified locally** · The build changed only the papers strips and their derived outputs. Both papers strips match the approved r3 files byte for byte. Checked the [box in the garden](../screenshots/revamp/papers-in-garden.png) beside the tent, crate, basket and book, the hit area and all six required views. H2 warm r4 fits the fire and draws in front of the near end of the bench. `pnpm check` passed with 139 unit and 31 browser tests. Committed in `1151f35`.

**T1 and H5 verified locally** · Both pairs of strips matched the approved files byte for byte. Checked the door, boots, book hit area and all six required views. `pnpm check` passed with 139 unit and 31 browser tests. Committed in `1151f35`.

**First group verified locally** · H1 r4, H2 r3 and H3 r2. Checked the [daylight scene](../screenshots/revamp/garden-day.png), the [shared fire placement](../screenshots/revamp/camp.png) and all six required views. The approved strips matched after compositing. `pnpm check` passed with 139 unit and 31 browser tests. Committed in `1151f35`.

## Roles

The user set this split. Follow it for every remaining row.

- **Orchestrator: GPT-6.3 Astra High.** Draws every asset programmatically and owns art direction. Talks with the user, records each approval, and dispatches and directs the delegates. Drawing is never delegated. Astra does no non-drawing work itself.
- **Delegate: Claude Opus 5.5 High.** Does all non-drawing work: this tracker and other docs, preview pages and tooling, integration into the art pipeline, builds, scene checks, tests, and commits when the user asks for one. Dispatch each task with T3 `delegate_task`, `model: claude-opus-5-5`, `providerInstanceId: claudeAgent`, `options: { effort: "high" }`. A delegate does not draw, change an approved design or start further delegates.
- **Reviewer: Claude Opus 5.5 High.** Scores every draft privately before the user sees it, per Workflow step 3. Each review is a fresh `delegate_task` with the same settings. The reviewer only reads and scores. It does not draw, edit files, preview, build, test or start delegates.
- **No substitution.** If that model or provider is unavailable, tell the user and wait. Never fall back to another model, a native subagent, or doing the work in the orchestrator.

Owner labels on earlier rows, such as `hermes_r3` or `coordinator`, name past artists and integrators.

## Art brief

Astra follows this brief for every drawing.

- Design from the object's purpose, materials, weight and viewing angle. You may replace the entire silhouette, construction and proportions. Keep the object recognizable and honor its functional contacts. Treat the existing frame and pivot as guides. Flag any proposed changes.
- Draw programmatically using the repo's pixel tools. Match the approved garden's 64×32 isometric tiles, pixel size, upper-left light, cool recessed shadows, warm highlights and selective outlines. Read `art/pixel/draw.mjs` and `art/pixel/palette.mjs` as needed. Pick one or two finished references at comparable scale from `public/art/pixel`.
- Build believable volume everywhere. Show the thickness of rims, edges and openings. Carry joints, grain, folds and bevels around corners onto shaded faces. Give every visible surface form and material detail, including backs, undersides and small fittings. No flat fills or blank planes. Use deliberate light and shadow instead of uniform speckling.
- Follow the load from each part to its support. Anchor ropes, line up bearings, seat feet, let cloth sag and cast contact shadows. In motion, keep rigid parts rigid and let weight, hinges, tension and wind determine what moves.
- Match the detail of the best existing pieces across the whole asset and across variants. Check the design visually at actual size and enlarged while drawing. Keep the silhouette readable at garden distance. Tiny decorations should never compete with the main shape.

| Reference | Study |
| --- | --- |
| Well, arches, portal door | `art/pixel/well.mjs`, `art/pixel/walls-arches.mjs`, `art/pixel/masonry.mjs`, `art/pixel/door.mjs` for depth, hardware and stone |
| Walnut Antikythera, benches, stump | `art/pixel/antikythera.mjs`, `art/pixel/bench.mjs`, `art/pixel/stump.mjs` for brass, end grain, bark and small details |
| Statues, trees and pond | `art/pixel/statues.mjs` for folds and anatomy, `art/pixel/branches.mjs` and `art/pixel/oaks.mjs` for foliage, `art/pixel/pond.mjs` for water and subtle motion |
| Bonfire and treehouse | `art/pixel/bonfire.mjs` and `art/pixel/tree-house.mjs` for warm light, structural joins and scale |

These references, the other upgraded trees including the sapling and hammock pines, and the saved solid wall and sun-and-moon alternatives are already resolved. Preserve them. The remaining ground work covers the surfaces around those objects.

## Workflow

1. **Pick the work.** Astra draws the next row, prioritizing requested changes. A group is a suggested order, not a dependency. Keep at most one small review group outstanding unless the user requests more. Non-drawing tasks can run as delegates alongside the drawing, each with a narrow scope. Never run two delegates that build or take shots at the same time.
2. **Draft.** Astra draws in the ignored `screenshots/revamp/<ID>/r<N>/` folder and renders the isolated art directly with the drawing helpers, privately, for review. No scene placement, shared file edits, global art build, browser work, scene checks, test suite or commits for a draft. Keep the previous revision available.
3. **Pass the Opus review.** Every draft, variant, animation and new revision gets a fresh Opus review before the user sees it, using the review brief below. It scores anatomical accuracy out of 10, or physical construction and plausibility for an asset without anatomy. 8/10 or higher passes. Below that, Astra redraws from the listed faults and sends the new revision for review. Each asset or pose gets at most four reviews in total, counting the first, and the count never resets for a new revision. After a fourth failure, stop: mark the row `blocked` and report the scores and faults to the user in text only, with no draft shown and no fifth review. Never show a failing or unreviewed draft, or one changed since it passed. A pass is not approval.
4. **Show the user.** Only a draft that passed step 3. Present a crisp daylight preview at 1× and enlarged with nearest-neighbor scaling, on a plain contrasting background. For a tile or atmospheric layer, use a small repeated sample or neutral swatch. Show the defining motion or key poses for animated work. Label each ID, revision and review score. Offer independent approval even if several drafts share one sheet. Send the images directly. Skip logs, code dumps, unrelated views, extra design options and testing drafts. A delegate may build or extend one small review page or helper; reuse it rather than rebuilding per draft.
5. **Wait for explicit approval of each design.** Record exactly which asset, revision and variants the user accepted. Silence, a question, another asset's approval, a passing review or a finished drawing never counts. If feedback is ambiguous, ask only about the affected row. Astra redraws, increments the revision, passes step 3 again and shows the changed detail. Keep other decisions intact. No placement or tests for a pending design.
6. **Integrate approved work only.** Astra draws any remaining frames from the approved design. New frames pass step 3, and any new pose, visible redesign or substantially changed motion then goes to the user for approval before placement. A delegate then moves the accepted source into the art pipeline, updates shared registries and runs one build for the ready rows. Never import the ignored draft directory into production. Preserve unrelated changes and any alternatives the user wants kept.
7. **Verify after approval.** A delegate inspects the approved work at garden scale in daylight, checks the relevant interactions below and shares the daylight result promptly. It batches the repository's remaining scene checks from `AGENTS.md` once per integrated set, sequentially. Keep night, snow and mobile out of draft reviews. Run `pnpm check` before pushing. A visual change needed to fix a defect goes back to Astra to draw, through step 3, then to the user. Record results and remaining issues.
8. **Close and resume.** A delegate records the accepted revision, durable source, checks and commit when made. Keep commit and push decisions separate from design approval. Commit only when the user asks. Never push or merge on design approval alone. At handoff report only the changed rows, outstanding decisions, blockers and next available work.

### Copyable delegate handoff

Send with `delegate_task`, `model: claude-opus-5-5`, `providerInstanceId: claudeAgent`, `options: { effort: "high" }`.

> Own **[task: tracker update, review page, integration, verification or commit]** for **[ID, asset, approved revision]**. Read `art/REVAMP.md` and `AGENTS.md`. Use the approved source at **[path]** and **[placement, pivot, contact guides]**. Touch only **[files]**. Do not draw, change the approved design, show the user a draft that has not passed Opus review, commit unless this brief says the user asked, push, or start further delegates. If a fix needs a visible change to the art, stop and report it. Return what you changed, checks run with results, and any concern, in a few lines.

### Copyable review brief

Send a fresh `delegate_task` for each review, with the same settings.

> Privately review **[ID, asset, pose or variant, revision]**, review **[n]** of 4. Open **[rendered frames at 1× and enlarged]** and the references **[paths]**. Score anatomical accuracy out of 10, or physical construction and plausibility if it has no anatomy. 8 passes. Check fidelity to the supplied references, perspective, proportion, joints and limbs, occlusion, weight and contact, and consistency across frames, as relevant. Do not draw, edit files, preview, build, test or start delegates. Return the score, then each fault with its fix, in a few lines.

### Progress tracking

Use the tables below as the single queue. A delegate edits this file at Astra's direction. Replace the last cell at each transition with the owner, revision, preview or source link, approval evidence, blocker or next step, and verification or commit when relevant. Use repo-relative paths. Draft folders are local and ignored by Git. When resuming elsewhere, recover the approved source or ask for the missing draft before substituting another version.

`queued → drafting → checking → review → approved → integrated → verified`. `checking` is the private Opus review and `review` is the user's. Log each Opus review in the last cell as `Opus <n>/4: <score>` with its asset or pose. Use `revise` to reopen a specific design, `blocked` with a reason and resume condition, including after a fourth failed Opus review, or `held` for deferred scope. When variants receive different decisions, split their row and carry forward the accepted revisions. Count only verified rows as finished. A short update can read “H1 r2 awaiting review · H2 r1 approved · H3 r1 revising the dial.”

## Asset queue

Each row is separately reviewable. Existing behavior is listed to preserve during integration. The design direction is open. Repeated pieces can share one contact sheet, with individual decisions for each variant.

### Characters, equipment and fabric

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| H1 | Hammock fabric and suspension | Preserve the two pines and attachment points. Span, weighted sag, hems, tension, knots. Show `idle` and `sway` with a guide for the reclining body. | verified | coordinator · User approved [r4](pixel/hammock.mjs) · Both outfits sway with the loaded cloth. The pines and ropes stay in place. |
| H2 | Hermes · `automaton` | Articulated bronze body, joint clearances, planted feet and lamp. Show `idle` and pond `refuse`. | verified | hermes_r3 · User approved [r3](pixel/hermes.mjs) idle and refuse. Warm pose tracked below. |
| H2 warm | Hermes by the fire | Turn towards fire, clear the stone ring and keep both hands clear of flames. | verified | Opus delegate · User explicitly approved [r4](../screenshots/revamp/H2/r4/hermes.mjs) warm only, now in [hermes.mjs](pixel/hermes.mjs) · Pivot at (−55, +17) px from fire center, matching the approved r4 fire fit. Lamp aligned, saved dock kept. Draws in front of the near end of the bench. All six views checked. `pnpm check` passed with 139 unit and 31 browser tests. |
| H3 | Radio | Cabinet depth, speaker recess, controls, aerial and lamp. Show `idle`, pond `fizz`, fire `tune`. | verified | radio_r2 · User approved [r2](pixel/radio.mjs) · Single dial. The fire pose sits behind the flames, clear of Hermes. |
| H4 | Man · `man` | Astra draws every pose to keep identity and anatomy consistent. Approve standing proportions first, then show a pose sheet for `idle`, `sit`, `nap`, `warm`, their four `Sweater` versions and boots-only `sleep`. Use approved H1 and T1 dimensions for final poses. | verified | Astra · User approved every pose of [H4/poses6/man.mjs](../screenshots/revamp/H4/poses6/man.mjs): standing [r3](../screenshots/revamp/H4/r3/man.mjs) for `idle`, the drawn `sit` and boots-only `sleep`, the r5 repaint of the original `warm` strips, and the Draft 6 repaint of the original `nap` strips, each with its `Sweater` version. Earlier sheets r1 to r5 and r7 are history. Integrated as [man.mjs](pixel/man.mjs) with 96×116 frames, pivot [48, 92] and the old timings. The fire pose takes the original shadow once and the naps are wrapped in `withSling`. Built strips match the approved frames in every visible pixel. Committed in `1151f35`. Docks, outfits and all six views checked after merging `origin/master`. |
| H5 | Book | Spine, covers with thickness, layered page edges, legible silhouette distinct from papers. Show `idle` and pond `flinch`. | verified | book · User approved [r1](pixel/book.mjs) · Hit area covers all frames. |
| H6 | Papers | The original wooden box, the plank crate of drafts and scrolls in `art/pixel/objects.mjs` at `e290d2d`, holding curled, layered sheets with overlap shadows and edges that catch light. Show `idle` and dry-fire `singe`. | verified | Opus delegate · User approved [r3](pixel/papers.mjs) idle and singe · The user rejected [r2](../screenshots/revamp/H6/r2/papers.mjs)'s loose sheets, seal and quill and wanted the wooden box back. The built `papers-idle.png` and `papers-singe.png` match `screenshots/revamp/H6/r3/` byte for byte. Frame 60×68 and pivot (30, 58) are unchanged. The hit area grows from x 12–49, y 22–68 to x 9–52, y 10–66. It covers every opaque pixel of all ten frames and leaves out the shadow and singe smoke. In [daylight](../screenshots/revamp/papers-in-garden.png) the box sits in front of the tent, behind the crate and basket, and the book draws in front. All six views checked. `pnpm check` passed with 139 unit and 31 browser tests. |
| T1 | Tent | Show structural support, fabric tension, seams, doorway depth, `idle` and `sway`. Coordinate the opening and lamp with H4. | verified | tent · User approved [r1](pixel/tent.mjs) · Sill [52, 118], sleep dock [60, 114]. Boots and lamp aligned. |

### Pottery and supplies

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| P1 | Amphora | One `amphora` sprite used twice. Hollow mouth, curved handles attached at both ends, turned clay, stable foot. | verified | Opus delegate · The user reopened P1 after seeing r9 and r12 with their scores and approved [r12](../screenshots/revamp/P1/r12/amphora.mjs) idle with “r12 is approved”. This is an explicit exception to the 8/10 gate for P1 r12 only, and no fifth review ran. Integrated as [amphora.mjs](pixel/amphora.mjs) for both placements, with 26×46 frames, pivot [13, 42], a 1000 ms looping `idle` and r12's own soft shadows only. The built `amphora-idle.png` matches r12 byte for byte. The first scene check showed the two placements overlapping, so the farther vase's mouth and handles read as rims stacked on the nearer one ([before crops](../screenshots/revamp/P1/amphora-crops.png)). On the orchestrating thread's direction, and with no art change, the pots moved in `src/pages/index.astro` from (0.85, 17.8) and (1.15, 18.25) to (1.0, 17.6) and (1.05, 18.45): 0.85 tiles apart along the `v`-side wall, 25.6 px across and 14.4 px down. The user approved r12 alone and hasn't seen the new placement. All six views checked: rims, handles and feet stand clear, and both are in front of the wall's footing ([daylight](../screenshots/revamp/P1/garden-day-final.png), [enlarged pair](../screenshots/revamp/P1/amphora-final.png)). `pnpm check` passed with 145 unit and 50 browser tests. Committed as “Integrate the approved P1 r12 amphora and space its two placements apart”. · Astra r12 idle Opus 4/4: 7/10, the handles merge into the rim, the shoulder creases, and the uneven band merges into the outline. · [r9](../screenshots/revamp/P1/r9/amphora.mjs) idle Opus 3/4: 7.5/10, redraw handle attachments, band, foot, rim and shadow before final review. · [r6](../screenshots/revamp/P1/r6/amphora.mjs) idle Opus 2/4: 7/10, redraw to align ellipses, round belly, inset handles and soften glaze. · [r4](../screenshots/revamp/P1/r4/amphora.mjs) idle Opus 1/4: 6.5/10, redraw for a continuous belly, a curved painted band, handle joints, a centered mouth and a wider foot. |
| P2 | Planted urn | Distinct bowl profile, inner rim, supported base and leaves emerging from soil. Show the idle motion. | queued | — |
| P3 | Crate | Boards with thickness, convincing corners, bracing, nails and grain that follows each board. | queued | — |
| P4 | Basket | Weave following the volume, opening and rim thickness, contents seated inside. | queued | — |

### Understory and fallen material

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| V1 | `bush` | Full shrub with a branching core, overlapping leaf masses and grounded shade. Use the approved leaf treatment to guide V2–V4. | queued | — |
| V2 | `bushLow` | Spreading habit, uneven crown, light between branches. | queued | — |
| V3 | `bushSmall` | Distinct compact structure with fewer, readable leaf clusters. | queued | — |
| V4 | `flowerBush` | Flowers at varied depths, partially hidden blooms, quiet color accents. | queued | — |
| V5 | `fern` | Tapering fronds unfurl from one crown, overlap and flex from the base. | queued | — |
| L1 | Boulders | Five current source variants. Give each a distinct mass, fractures, angular facets and buried foot. | queued | — |
| L2 | Pebbles | Three current source variants. Vary grouping, scale and stone orientation. | queued | — |
| L3 | Slab | Exposed thickness, worn edge, bedding and soil contact. | queued | — |
| L4 | Fallen wood | Two current source variants. Branch scars, broken ends, bark, settling into turf. Preserve the sitting benches. | queued | — |

Show V1–V5 with a representative idle movement and a readable still first frame for painted scenery. L1–L4 are ground decorations. Their source counts describe the existing tileset, not a limit on redesign.

### Ground and weather

Start with G1 as the common material reference. Use its accepted colors and tile edges for adjoining patches. For each surface show the transition as well as the center. Keep local contrast low enough for the draggable objects to stand out.

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| G1 | Grass and meadow | Green, intermediate and dry turf, patches, flowers and corner transitions. Show a repeating diamond-tile sample. | queued | — |
| G2 | Forest floor | Grass fading into leaf litter and cooler shade, matching the repeating wood floor. | queued | — |
| G3 | Fire apron | Scorched soil, ash and worn stone transitioning to grass. Preserve the fire ring and its footprint. | queued | — |
| G4 | Pond surround | Damp earth, stone and turf meeting the existing bank. Preserve the koi, water and shoreline art. | queued | — |
| G5 | Treehouse soil | Worn earth and scattered leaves around the root footprint. Preserve the upgraded tree. | queued | — |
| G6 | Wall beds and borders | Ground-level planting strip, stones and soil thinning at collapsed ends. Preserve arches and rubble sprites. | queued | — |
| G7 | Snow | Snow tile set, subtle relief, drifts and contact shading. Include the thawed edge around the fire in the sample. | queued | — |
| W1 | Cloud shadows | Tileable shadow field with soft, varied density and readable edges. Show the multiply effect on a small swatch. | queued | — |
| W2 | Fog | Tileable translucent banks with layered depth. Show the screen blend on a swatch with light and dark forms. | queued | — |

## Integration notes for delegates

- **Sprites.** Read the live definitions in `art/pixel/features.mjs`, `art/pixel/objects.mjs` and `art/pixel/scenery.mjs`. Replace only the approved entries. Check `art/pixel/strips.mjs` for strip overrides. Respect current IDs, anchors, reaction timing, loop behavior and sorting. Update related docs, comments and attributions if the underlying use changes.
- **Interactions.** Read `src/garden/definition.ts` and `src/garden/world.ts` for contact guides. Keep routes, saved placements and interaction rules. Check click areas, lamp positions and return or dock behavior. Verify both benches, the hammock's separate tree layers, fire poses, weather outfits and tent sleep when relevant. The man is `about`, radio `stalker`, Hermes `hermes`, book `virtues`, papers `blogs` for placement checks.
- **Ground.** Inspect `art/pixel/tileset.mjs` and `art/pixel/ground.mjs` for plantings, weighted repeats, flips, apron masks and tile boundaries. Check planted and painted instances, especially where the forest repeats. Preserve the cloud and fog blend modes and reduced-motion behavior in `src/renderers/pixel/pixel.css`.
- **Build.** Only one delegate at a time runs `node scripts/pixel/build-art.mjs`. It rewrites `public/art/pixel`, `art/pixel/preview.png` and `src/renderers/pixel/art.generated.ts`. Inspect the diff for unrelated changes. Use `pnpm shot` or the existing browser checks for scene review. Never run concurrent builds or shots.
