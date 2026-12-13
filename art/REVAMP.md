# Garden art revamp

Use this file as the handoff and the live tracker. Start from the current checkout, read the latest user feedback, and resume open rows before starting new ones. The art at `e290d2d` is the approved starting point.

## Roles

The user set this split. Follow it for every remaining row.

- **Orchestrator: GPT-6.3 Astra High.** Draws every asset programmatically and owns art direction. Talks with the user, records each approval, and dispatches and directs the delegates. Drawing is never delegated. Astra does no non-drawing work itself.
- **Delegate: Claude Opus 5.5 High.** Does all non-drawing work: this tracker and other docs, preview pages and tooling, integration into the art pipeline, builds, scene checks, tests, and commits when the user asks for one. Dispatch each task with T3 `delegate_task`, `model: claude-opus-5-5`, `providerInstanceId: claudeAgent`, `options: { effort: "high" }`. A delegate does not draw, change an approved design or start further delegates.
- **No substitution.** If that model or provider is unavailable, tell the user and wait. Never fall back to another model, a native subagent, or doing the work in the orchestrator.

Owner labels on earlier rows, such as `hermes_r3` or `coordinator`, name past artists and integrators.

## Astra's usage

Astra's 5-hour limit fills from re-reading its thread on every step.  Follow these rules in every drafting turn.

- **One step per iteration.** After each edit, Astra runs the draft tool once, `node scripts/pixel/draft.mjs <module> [export] [--clip <name>] [--ref <module>] [--out <png>]`. It renders every clip, runs the checks, writes one contact sheet and prints a short summary. Astra does not write its own render, crop, scale or histogram commands, and does not add a `render.mjs` to a draft folder.
- **One picture per iteration.** Astra opens only that contact sheet, never separate frames or a garden screenshot. When the tool says the sheet is over 1600 px tall, rerun it with `--clip` for the clip being worked on. Scene shots, including the six views in `AGENTS.md`, belong to the delegate in step 6.
- **Short output.** A command Astra runs prints about ten lines at most. Longer output goes to a log in the draft folder, and Astra prints only its failing lines. Astra reads source by line range, not whole files, and doesn't print full diffs.

## Art brief

Astra follows this brief for every drawing.

- Don't copy, trace or lightly rework the asset being replaced. Design it fresh. Take only its footprint, pivot and functional contacts from the old sprite. The references below set the bar for quality and style, not designs to borrow from.
- Design from the object's purpose, materials, weight and viewing angle. You may replace the entire silhouette, construction and proportions. Keep the object recognizable and honor its functional contacts. Treat the existing frame and pivot as guides. Flag any proposed changes.
- Draw programmatically using the repo's pixel tools. Match the approved garden's 64×32 isometric tiles, pixel size, upper-left light, cool recessed shadows, warm highlights and selective outlines. Read `art/pixel/draw.mjs` and `art/pixel/palette.mjs` as needed. Pick one or two finished references at comparable scale from `public/art/pixel`. Keep the overall style consistent.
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
2. **Draft.** Astra draws in the ignored `screenshots/revamp/<ID>/r<N>/` folder and renders the isolated art with the draft tool. No scene placement, shared file edits, global art build, browser work, scene checks, test suite or commits for a draft. Keep the previous revision available.
3. **Show the user.** After each draft or revision, Astra shows the draft tool's contact sheet directly to the user: a crisp daylight preview at 1× and enlarged with nearest-neighbor scaling, on a plain contrasting background. For a tile or atmospheric layer, use a small repeated sample or neutral swatch. Show the defining motion or key poses for animated work. Label each ID and revision. Offer independent approval even if several drafts share one sheet. Send the images directly. Skip logs, code dumps, unrelated views, extra design options and testing drafts. Reuse the contact sheet. Don't build a review page per draft.
4. **Wait for explicit approval of each design.** Record exactly which asset, revision and variants the user accepted. Silence, a question, another asset's approval or a finished drawing never counts. If feedback is ambiguous, ask only about the affected row. Astra redraws, increments the revision and shows the changed detail. Keep other decisions intact. No placement or tests for a pending design.
5. **Integrate approved work only.** Astra draws any remaining frames from the approved design. Any new pose, visible redesign or substantially changed motion goes to the user for approval before placement. A delegate then moves the accepted source into the art pipeline, updates shared registries and runs one build for the ready rows. Never import the ignored draft directory into production. Preserve unrelated changes and any alternatives the user wants kept.
6. **Verify after approval.** A delegate inspects the approved work at garden scale in daylight, checks the relevant interactions below and shares the daylight result promptly. It batches the repository's remaining scene checks from `AGENTS.md` once per integrated set, sequentially. Keep night, snow and mobile out of draft reviews. Run `pnpm check` before pushing. A visual change needed to fix a defect goes back to Astra to draw, then to the user. Record results and remaining issues.
7. **Close and resume.** A delegate records the accepted revision, durable source, checks and commit when made. Keep commit and push decisions separate from design approval. Commit only when the user asks. Never push or merge on design approval alone. At handoff report only the changed rows, outstanding decisions, blockers and next available work.

### Copyable delegate handoff

Send with `delegate_task`, `model: claude-opus-5-5`, `providerInstanceId: claudeAgent`, `options: { effort: "high" }`.

> Own **[task: tracker update, review page, integration, verification or commit]** for **[ID, asset, approved revision]**. Read `art/REVAMP.md` and `AGENTS.md`. Use the approved source at **[path]** and **[placement, pivot, contact guides]**. Touch only **[files]**. Do not draw, change the approved design, commit unless this brief says the user asked, push, or start further delegates. If a fix needs a visible change to the art, stop and report it. Return what you changed, checks run with results, and any concern, in a few lines.

### Progress tracking

Use the tables below as the single queue. A delegate edits this file at Astra's direction. Replace the last cell at each transition with the owner and one short sentence: the approved revision, blocker or next step, with a source link or commit when relevant. Keep history and review scores out of it. Use repo-relative paths. Draft folders are local and ignored by Git. When resuming elsewhere, recover the approved source or ask for the missing draft before substituting another version.

`queued → drafting → review → approved → integrated → verified`. `review` is the user's. Use `revise` to reopen a specific design, `blocked` with a reason and resume condition, or `held` for deferred scope. When variants receive different decisions, split their row and carry forward the accepted revisions. Count only verified rows as finished. A short update can read “H1 r2 awaiting review · H2 r1 approved · H3 r1 revising the dial.”

## Asset queue

Each row is separately reviewable. Existing behavior is listed to preserve during integration. The design direction is open. Repeated pieces can share one contact sheet, with individual decisions for each variant.

### Tooling

The draft tool is built. Fix or extend it through a delegate.

| ID | Tool | Requirements | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| D1 | Draft tool, [draft.mjs](../scripts/pixel/draft.mjs) | Takes the path of a draft module and the name of its export, an asset of the shape `{ w, h, pivot, clips }` that `art/pixel/papers.mjs` uses. In one run it renders every clip and writes one `contact.png` beside the module. The sheet shows each clip's frames in a labeled row at 1× and enlarged with nearest-neighbor scaling, with the pivot marked, on a plain gray background, at most 1600 px wide and tall. `--clip` renders one clip. `--ref` adds the reference's clip of the same name, or its first clip, at the same scale. It prints one line per clip with frame count, opaque bounds, pixels touching the frame edge, color count and repeated frames, then `PASS` or each failed check. Nothing else goes to standard output. Used for Astra's iterations and the user preview in step 3. | verified | Opus delegate · Built in `e102377` and `c5e572b`, tested by `src/draft.test.ts`. |

### Characters, equipment and fabric

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| H1 | Hammock fabric and suspension | Preserve the two pines and attachment points. Span, weighted sag, hems, tension, knots. Show `idle` and `sway` with a guide for the reclining body. | verified | coordinator · User approved [r4](pixel/hammock.mjs), committed in `1151f35`. |
| H2 | Hermes · `automaton` | Articulated bronze body, joint clearances, planted feet and lamp. Show `idle` and pond `refuse`. | verified | hermes_r3 · User approved [r3](pixel/hermes.mjs) idle and refuse, committed in `1151f35`. |
| H2 warm | Hermes by the fire | Turn towards fire, clear the stone ring and keep both hands clear of flames. | verified | Opus delegate · User approved r4 warm only, now in [hermes.mjs](pixel/hermes.mjs) and committed in `1151f35`. |
| H3 | Radio | Cabinet depth, speaker recess, controls, aerial and lamp. Show `idle`, pond `fizz`, fire `tune`. | verified | radio_r2 · User approved [r2](pixel/radio.mjs) with a single dial, committed in `1151f35`. |
| H4 | Man · `man` | Astra draws every pose to keep identity and anatomy consistent. Approve standing proportions first, then show a pose sheet for `idle`, `sit`, `nap`, `warm`, their four `Sweater` versions and boots-only `sleep`. Use approved H1 and T1 dimensions for final poses. | verified | Astra · User approved every pose, integrated as [man.mjs](pixel/man.mjs) and committed in `1151f35`. |
| H5 | Book | Spine, covers with thickness, layered page edges, legible silhouette distinct from papers. Show `idle` and pond `flinch`. | verified | book · User approved [r1](pixel/book.mjs), committed in `1151f35`. |
| H6 | Papers | The original wooden box, the plank crate of drafts and scrolls in `art/pixel/objects.mjs` at `e290d2d`, holding curled, layered sheets with overlap shadows and edges that catch light. Show `idle` and dry-fire `singe`. | verified | Opus delegate · User approved [r3](pixel/papers.mjs) idle and singe in the original wooden box, committed in `1151f35`. |
| T1 | Tent | Show structural support, fabric tension, seams, doorway depth, `idle` and `sway`. Coordinate the opening and lamp with H4. | verified | tent · User approved [r1](pixel/tent.mjs), committed in `1151f35`. |

### Pottery and supplies

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| P1 | Amphora | One `amphora` sprite used twice. Hollow mouth, curved handles attached at both ends, turned clay, stable foot. | verified | Opus delegate · User approved [r12](pixel/amphora.mjs) but hasn't seen the respaced placements, committed in `072ae23`. |
| P2 | Planted urn | Distinct bowl profile, inner rim, supported base and leaves emerging from soil. Show the idle motion. | verified | Opus delegate · User approved [r4](pixel/urn.mjs), committed in `e994cad` with r13 kept unused as [urn-r13.mjs](pixel/urn-r13.mjs). |
| P3 | Crate | Boards with thickness, convincing corners, bracing, nails and grain that follows each board. | blocked | Astra · The user rejected every revision through [r8](../screenshots/revamp/P3/r8/crate.mjs), so the old crate stays unless the user reopens P3. |
| P4 | Basket | Weave following the volume, opening and rim thickness. Eggs are optional. Any contents sit naturally inside. | verified | Opus delegate · User approved r4 with scrolls, integrated as [basket.mjs](pixel/basket.mjs), committed in `050fe61`. |

### Understory and fallen material

| ID | Asset | Draft focus and required coverage | State | Owner, revision and handoff |
| --- | --- | --- | --- | --- |
| V1 | `bush` | Full shrub with a branching core, overlapping leaf masses and grounded shade. Use the approved leaf treatment to guide V2–V4. | verified | Opus delegate · User approved r5, integrated as [bush.mjs](pixel/bush.mjs), committed in `050fe61`. |
| V2 | `bushLow` | Spreading habit, uneven crown, light between branches. | verified | Opus delegate · User approved r1 with the edge fix, integrated as [bush-low.mjs](pixel/bush-low.mjs), committed in `050fe61`. |
| V3 | `bushSmall` | Distinct compact structure with fewer, readable leaf clusters. | verified | Opus delegate · User approved r3, integrated unchanged but for its imports as [bush-small.mjs](pixel/bush-small.mjs), six scene views and `pnpm check` clean, committed in `050fe61`. |
| V4 | `flowerBush` | Flowers at varied depths, partially hidden blooms, quiet color accents. | verified | Opus delegate · User approved r3 with blue petals, golden centers and all idle frames, integrated unchanged but for its imports as [flower-bush.mjs](pixel/flower-bush.mjs), six scene views and `pnpm check` clean, committed in "Integrate the approved V4 r3 flower bush and V5 r5 fern". |
| V5 | `fern` | Tapering fronds unfurl from one crown, overlap and flex from the base. | verified | Opus delegate · User approved [r5](../screenshots/revamp/V5/r5/fern.mjs) with its dark outline and all four idle frames, integrated unchanged but for its imports as [fern.mjs](pixel/fern.mjs) on the old frame and pivot, six scene views and `pnpm check` clean, committed in "Integrate the approved V4 r3 flower bush and V5 r5 fern". |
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
