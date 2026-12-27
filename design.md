# Design: the camp in the clearing

Why the garden is built the way it is. The README says what each module owns and how a renderer mounts the core. This file keeps what the code cannot say: the problem, the decisions the rest depends on, and the tradeoffs accepted for them.

## Problem

The landing page is a small isometric scene: 11 draggable objects, 6 fixed features, two log seats, two ruined walls and a forest. It has to feel alive, follow real weather and time, remember where the visitor put things, and let the ten linked objects take visitors to their pages, with no perceptible load. Four constraints shape it:

1. **Instant.** With JS off, first paint is the garden, already clickable. With JS on, the stage stays hidden until the first time and weather reading is drawn and its images are in, 10 s at most, then is uncovered block by block, so the scene appears once and whole.
2. **Links are the navigation.** No interaction can hide, remove or strand an object.
3. **One list.** Adding an object or interaction is one edit. A missing page fails the build, a missing sprite fails the type-check, and a missing clip fails `checkArtSet` in the tests.
4. **The core holds no pictures.** `src/garden` holds the scene with its lights, the layout state, the weather and the projection, but no sprite images and no drawing code. The pixel renderer draws them, and another style could replace it.

## Load-bearing decisions

1. **The registry is the only list, and objects own their interactions.** Everything else is derived from `definition.ts` and the features in `world.ts`, or checked against them at build: markup, text nav, keyboard arrange, badges and announcements. There is no global rules table, so finding what the book does means reading the book's entry. Features only own their closed-vocabulary ambient reaction. Effects are data: they animate and speak, and never remove, hide or permanently alter anything.

2. **Placement is semantic.** A docked object stores `{kind:'docked', feature:'hammock'}`, not coordinates. If the hammock moves in the layout, the man moves with it. If a dock rule disappears, the object goes home. An object beside another stores `{kind:'with', object:'links'}`, so the man at the door goes where the door goes. The object it stands with can't itself stand with another, so there are no chains to follow.

3. **One owner for position state.** `session.ts` owns committed layout, gesture preview and storage. The DOM is output, never a second store.
   - Each object gets its own key, `garden:v2:<id>`. Two tabs moving different objects can't clobber each other, and two tabs moving the same object resolve last drop wins. `storage` events are merged at the read boundary.
   - A remote update to the object being dragged is held until the gesture ends.
   - The decoder never throws. It handles corrupt data, unknown ids (dropped), `was` aliases (renamed), added objects (placed at `home`) and illegal spots (sent home).
   - A coordinate-system change bumps the schema version and adds an explicit migration from the old one.
   - Storage unavailable → in-memory session plus "changes won't be saved".

4. **Projection and depth live in CSS.** Each piece carries `--u/--v`. The core's `projection.css` computes `translate` from them and `z-index` from foot depth, so the no-JS page, the pre-paint script and every drag frame use one formula. The pixel renderer's `pixel.css` replaces that `translate` with its own copy, rounded to whole pixels. JS keeps the projection as `toScreen` and its inverse `toGrid` for pointer input. `space.test.ts` checks `projection.css` against `toScreen`, and no test reads the renderer's copy.
   - The walls stand only along the two back edges, so they draw behind every piece. The forest's trees draw in a layer behind the walls, or, nearer than the side corners, in a layer in front of the camp. The few trees that stand inside the camp's square, in its corners, sort by depth like any other piece.
   - A long piece such as a bench has no single depth, so it draws as slices that each sort on their own.
   - Each layer of the painted woods is one stacking context, which keeps its thousands of pictures out of every repaint, so nothing can sort between two of its trees. A visiting animal draws over the layer, with the shape of each nearer tree cut out of it.

5. **Hit areas are generated from the art.** The art build computes each sprite's alpha hull, the union across its frames, and one for a clip that would otherwise cover its neighbour, and the renderer applies it as `clip-path`. Transparent pixels never steal clicks. The focus ring lives on an unclipped wrapper. Drop targets use the features' ground polygons (highest priority wins), tested at the dragged object's foot. An object that the dragged one `meets` is a target too, within about a tile of its foot. It wins over a feature the dragged object has no rule on, and loses to one it has.

6. **No framework.**
   - Astro renders the DOM once.
   - Idle loops are CSS `steps()`.
   - Visiting animals are the exception to both: JS adds each one when it comes and draws its frames on a canvas from the pure timeline in `wildlife.ts`. Their pictures, their drawing code and the list of the woods' trees load only then.
   - Weather particles and embers draw on one canvas, whose loop stops while the page is hidden.
   - Reduced motion shows still frames and no particles; announcements still fire.

7. **Navigation is a real MPA, made instant by the platform.**
   - **Prerender:** Speculation Rules prerender destinations on hover or focus in Chrome and Edge. Other browsers ignore the rules. They leave out `/guestbook/`, which opens in place, and the book's close mark, so neither prerenders a second garden.
   - **The one exception:** the guest book opens over the garden as a modal `<dialog>` and pushes `/guestbook/`, so the garden keeps running under it. `/guestbook/` is the same garden page with the book open, for a deep link and for JS off.
   - **Transitions:** `@view-transition { navigation: auto }` plus matching sprite and badge names.
   - **Back:** the garden is kept bfcache-eligible, so Back usually restores it live; `pageshow` re-derives the environment.
   - **Not kept alive:** no ClientRouter and no persistent garden. Sub-pages ship none of the garden's JS, and CSS animations would restart under `transition:persist` anyway. A page that needs a script brings it itself: the timeline post draws its chart with a script in its own Markdown, and `pres.html` loads remark.

8. **Environment is one subscription.** `watchEnvironment(cb)` emits synchronously with the best value available *now*:

   - the cached observation, or
   - the clock with the cached sunrise and sunset, or
   - the clock with a neutral sunrise and sunset

   It emits again when Open-Meteo answers, and every minute. The garden shows **the owner's weather and local time** at a fixed place from `site.config.ts`, so the browser calls Open-Meteo directly (CORS, no key, per-visitor rate limits) and the garden needs no server. The site's one server is the guest book's worker in `guestbook/`, which only the open book calls. `environment.ts` decodes the response at that boundary, so Open-Meteo's wire shape never leaves it. `deriveEnvironment(obs, place, now)` is pure, and time of day is computed in the owner's timezone.

## Tradeoffs accepted

- We accept having no shaders in the garden (normal-mapped light, water displacement, bloom) in exchange for zero engine JS, a garden that's clickable before JS runs, and native a11y.
- We accept that the garden restarts its animations on forward navigation in exchange for sub-pages with none of the garden's JS. bfcache usually covers Back.
- We accept that a browser without speculation rules does not prerender and one without cross-document view transitions does not morph, in exchange for using only platform features. Each missing feature costs only its own effect. The way to the about page is the one exception. A cut to a dark page is too sudden, so there a script fades the garden to black.
- We accept inlining a small pre-paint script, which isn't separately cacheable, in exchange for no layout flash.
- We accept a short empty stage on load, about 30 ms on a repeat visit and as long as the images take on a first one, in exchange for no sprites popping in and no flash of the daytime scene at night.
- We accept the projection existing three times (the core's CSS, the pixel renderer's rounded CSS, and TS) in exchange for no-JS rendering and whole-pixel sprites. A test pins the core's CSS to the TS. Nothing pins the renderer's copy.
- We accept cutting long pieces into slices in exchange for correct depth without an engine.
