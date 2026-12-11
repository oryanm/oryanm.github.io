# Design: the camp in the clearing on Astro + DOM sprites

Stack #1 from `research.md`. This is a synthesized sketch: candidate 2 (GPT-6.1-sol) is the base, with grafts from candidate 1 (Opus). Bodies are `not implemented`. This is the contract to build against.

## Problem

The landing page is a small isometric scene: 9 draggable objects, 6 fixed features, two log seats, two ruined walls and a forest. It has to feel alive, follow real weather and time, remember where the visitor put things, and route every object to a real page, with no perceptible load. Four constraints shape it:

1. **Instant.** With JS off, first paint is the garden, already clickable. With JS on, the stage stays hidden until the first time and weather reading is drawn and its images are in, 3 s at most, then opens as a diamond from the campfire, so the scene appears once and whole.
2. **Links are the navigation.** No interaction can hide, remove or strand an object.
3. **One list.** Adding an object or interaction is one edit. The build fails if the art, the page, or a clip name is missing.
4. **Art style undecided.** The renderer sits behind one function so it can become PixiJS later.

## Usage (caller's view)

**Add an object** with one entry. Its art comes from `art/prism.aseprite` (tags: `idle`, `sparkle`) and its page is `src/pages/gql-tools.astro`.

```ts
// src/garden/definition.ts
object({
  id: 'gql-tools', label: 'GraphQL tools', sprite: assets.prism,
  href: '/gql-tools/', home: { u: 7, v: 4 },
  interactions: { well: { clip: 'sparkle', settle: 'dock' } },
}),
```

From that one entry the build derives:

- the garden anchor
- the text-nav entry
- the keyboard "arrange" option
- the prerender rule
- the view-transition name
- the drop behaviour

It fails the build or type-check when:

- `assets.prism` doesn't exist
- `sparkle` isn't a tag in the art
- `/gql-tools/` isn't a built page
- `home` sits inside the pond

**Add an interaction** on the object that owns it. One line in that object's `interactions`:

```ts
interactions: {
  hammock: { clip: 'nap', settle: 'dock' },
  bonfire: { clip: 'warm', settle: 'dock', when: 'night' },
}
```

Features own their *own* ambient reaction to any drop, from a closed vocabulary:

```ts
// in art/features.ts (generated geometry + authored reaction)
pond: { reaction: 'ripple' }, bonfire: { reaction: 'flare' }
```

What happens on a drop:

- **Object has a rule:** the object plays its clip and the feature plays its reaction.
- **No rule, drop on a feature:** the feature reacts and the object is nudged just off the feature's edge onto the nearest legal ground spot.

Free placement is the default: any object can sit anywhere on legal ground without docking to anything.
- **No rule, open ground:** the object stays where it was dropped.

**Mount it.** There is exactly one call site:

```astro
---
// src/components/Garden.astro (markup is rendered from the registry at build time)
import { scene } from '../garden/definition';
---
<div data-garden style={worldVars()}>
  {scene.features.map(f => <div class="piece feature" data-feature={f.id} style={uv(f.at)} aria-hidden="true" />)}
  {scene.objects.map(o => (
    <a class="piece object" href={o.href} data-object={o.id} style={uv(o.home)}
       aria-label={o.label}><span class="sprite" data-sprite={o.sprite.name} /></a>))}
  <canvas class="weather" aria-hidden="true" />
  <nav class="garden-index">{/* text links, same registry */}</nav>
</div>
<script is:inline set:html={prePaintLayoutScript} />   <!-- saved positions applied before first paint -->
<script> import { mountGarden } from '../garden'; mountGarden(document.querySelector('[data-garden]')!); </script>
```

Sub-pages ship zero JS. The `ObjectBadge` component shares `view-transition-name: obj-<id>` with the garden sprite, so the radio morphs into the header of the stalker page:

```astro
<Base title="stalker"><header><ObjectBadge id="stalker" /><h1>stalker</h1></header>…</Base>
```

## Shape

### Module map

```
art/*.aseprite | *.kra             source of truth for pixels, clips, pivots
scripts/art.ts                     export → atlas + art/generated.ts + generated.css (hull clip-paths, keyframes)
src/garden/
  definition.ts   THE registry: objects (+ their interactions); compileScene()        ← humans edit
  session.ts      sole owner of layout + gesture + localStorage; resolveDrop (pure)     [internal]
  environment.ts  sole owner of weather fetch, cache, clock → Environment               [internal]
  space.ts        pure geometry: TILE, toGrid (inverse projection), polygons, legality  [internal]
  index.ts        mountGarden(root) — DOM, pointer/keyboard, effects, particles, CSS vars
src/components/Garden.astro, ObjectBadge.astro
src/site.config.ts                 owner's fixed place: lat, lon, label, IANA timeZone
integrations/garden.ts             runs art.ts; bundles pre-paint IIFE; post-build route/geometry checks
```

Lint (`no-restricted-imports`) lets code outside `src/garden/` import only `index.ts` and `definition.ts`. The longest chain is `index → session → space`.

### Data structures

```ts
// space.ts — world units, never pixels
export type UV = Readonly<{ u: number; v: number }>;
export type Polygon = readonly UV[];
export const TILE = { w: 64, h: 32 } as const;      // emitted into CSS as --tw/--th; one source

// art/generated.ts — generated, never edited
export type Sprite<C extends string> = Readonly<{
  name: string; pivot: { x: number; y: number };
  hull: string;                                      // CSS polygon(), union of all frames' alpha
  clips: Readonly<Record<C, { frames: number; ms: number; loop: boolean }>>;
}>;
export declare const features: {                     // geometry authored in art, reaction authored here
  pond: { label: string; polygon: Polygon; dock: UV; priority: number; reaction: FeatureReaction; light?: Light }; /* … */
};
type FeatureReaction = 'ripple' | 'sway' | 'flare' | 'draw' | 'none';

// definition.ts
export type FeatureId = keyof typeof features;
export type EnvPredicate = 'day' | 'night' | 'wet' | 'dry';
type Reaction<C extends string> = Readonly<{ clip: C; settle: 'dock' | 'return' | 'nudge'; when?: EnvPredicate; say?: string }>;
type ObjectSpec<S extends Sprite<any>> = Readonly<{
  id: string; label: string; sprite: S; href: `/${string}/`; home: UV;
  interactions: Partial<Record<FeatureId, Reaction<keyof S['clips'] & string>>>;
  was?: readonly string[];                           // former ids; a rename keeps saved positions
}>;
export type ObjectId = (typeof objects)[number]['id'];
export type Scene = Readonly<{ objects: typeof objects; features: typeof features; byId: ReadonlyMap<ObjectId, …>; aliases: ReadonlyMap<string, ObjectId> }>;

// session.ts
type Placement = { kind: 'ground'; at: UV } | { kind: 'docked'; feature: FeatureId };
type Layout = Readonly<Record<ObjectId, Placement>>;   // always complete
type Gesture = { kind: 'idle' } | { kind: 'moving'; object: ObjectId; origin: Placement; preview: UV };
type Outcome = { object: ObjectId; clip?: string; feature?: FeatureId; featureReaction: FeatureReaction; message: string };

// environment.ts
type Environment = Readonly<{
  place: { label: string; timeZone: string }; source: 'live' | 'stale' | 'fallback';
  phase: 'dawn' | 'day' | 'dusk' | 'night';
  light: { darkness: number; ambient: string; warmth: number; cloud: number };
  wet: boolean;
  particles: { kind: 'none' | 'rain' | 'snow' | 'fireflies' | 'leaves' | 'embers'; intensity: number; wind: number };
  lightning: boolean;
}>;
```

### Load-bearing decisions

1. **The registry is the only list, and objects own their interactions.** Everything else is derived from `definition.ts` or checked against it at build: markup, text nav, arrange controls, prerender URLs, badges and announcements. There is no global rules table, so finding what the book does means reading the book's entry. Features only own their closed-vocabulary ambient reaction. Effects are data: they animate and speak, and never remove, hide or permanently alter anything.

2. **Placement is semantic.** A docked object stores `{kind:'docked', feature:'hammock'}`, not coordinates. If the hammock moves in the art, the man moves with it. If a dock rule disappears, the object goes home.

3. **One owner for position state.** `session.ts` owns committed layout, gesture preview and storage. The DOM is output, never a second store.
   - Each object gets its own key, `garden:v2:<id>`. Two tabs moving different objects can't clobber each other, and two tabs moving the same object resolve last drop wins. `storage` events are merged at the read boundary.
   - A remote update to the object being dragged is held until the gesture ends.
   - The decoder never throws. It handles corrupt data, unknown ids (dropped), `was` aliases (renamed), added objects (placed at `home`) and illegal spots (sent home).
   - A coordinate-system change bumps the schema version and adds an explicit migration that inverts the old projection.
   - Storage unavailable → in-memory session plus "changes won't be saved".

4. **Projection and depth live in CSS.** Each piece carries `--u/--v`. A shared rule computes `transform` and `z-index` from foot depth, so the no-JS page, the pre-paint script and every drag frame use one formula. JS only has the inverse (`space.toGrid`) for pointer input. A Playwright round-trip test keeps the two in sync.
   - The walls stand only along the two back edges, so they draw behind every piece. The painted wood is split into a layer behind the walls and a layer in front of the camp.
   - Legal footprints keep props from crossing walls.

5. **Hit areas are generated from the art.** `scripts/art.ts` computes each sprite's alpha hull, using the union across frames, and emits it as `clip-path`. Transparent pixels never steal clicks. The focus ring lives on an unclipped wrapper. Drop targets use the features' ground polygons (highest priority wins), tested at the dragged object's foot pivot.

6. **No framework and no always-on loop.**
   - Astro renders the DOM once.
   - Idle loops are CSS `steps()`.
   - A single rAF runs only while something is moving: a drag, an active effect, or live particles.
   - On `visibilitychange`, loops pause and the scene is re-derived.
   - Reduced motion shows still frames and no particles; announcements still fire.

7. **Navigation is a real MPA, made instant by the platform.**
   - **Prerender:** Speculation Rules prerender destinations on hover or focus (Chrome/Edge). Other browsers fall back to prefetch.
   - **Transitions:** `@view-transition { navigation: auto }` plus matching sprite and badge names (Chrome 126+, Safari 18.2+).
   - **Back:** the garden is kept bfcache-eligible, so Back usually restores it live; `pageshow` re-derives the environment.
   - **Not kept alive:** no ClientRouter and no persistent garden. Sub-pages stay zero-JS, and CSS animations would restart under `transition:persist` anyway.

8. **Environment is one subscription.** `watchEnvironment(cb)` emits synchronously with the best value available *now*:

   - the cached observation, or
   - clock + last sunrise/sunset, or
   - a neutral fallback

   It emits again when Open-Meteo answers. The garden shows **the owner's weather and local time** at a fixed place from `site.config.ts`, so the browser calls Open-Meteo directly (CORS, no key, per-visitor rate limits) and there is no server at all. `environment.ts` decodes the response at that boundary, so Open-Meteo's wire shape never leaves it. `deriveEnvironment(obs, place, now)` is pure, and time of day is computed in the owner's timezone.

### Interface depth

| Module | Public surface | Hides |
|---|---|---|
| `index` | `mountGarden(root): dispose` | pointer capture, click-vs-drag (6px), keyboard arrange, a11y announcements, effect sequencing, rAF lifecycle, particles, CSS var mapping |
| `session` | `openSession(scene, onChange) → { read, send(Command), dispose }` | storage keys, schema, migrations, aliases, cross-tab merge, legality, dock resolution |
| `environment` | `watchEnvironment(cb)` | fetch, SWR cache, timeouts/backoff, clock, WMO→scene mapping, sun-phase math |
| `definition` | `scene`, `ObjectId`, `FeatureId` | compile-time checks, indexes |

```ts
export function mountGarden(root: HTMLElement): () => void { throw new Error('not implemented'); }
export function openSession(scene: Scene, onChange: (s: Snapshot, o?: Outcome) => void): Session { throw new Error('not implemented'); }
function resolveDrop(scene: Scene, env: Environment, id: ObjectId, origin: Placement, at: UV): { placement: Placement; outcome: Outcome } {
  // TODO feature = highest-priority polygon containing foot pivot at `at`
  // TODO rule = byId(id).interactions[feature] if its `when` holds in env
  // TODO rule ? settle(rule.settle) : feature ? nudgeOff(feature, at) : legal(at) ? ground(at) : nearestLegal(at)
  // TODO commit placement BEFORE playing outcome; replaying the same drop writes the same value
  throw new Error('not implemented');
}
export function watchEnvironment(cb: (e: Environment) => void): () => void { throw new Error('not implemented'); }
```

## Synthesis decision

Both runners independently chose Astro + DOM/CSS sprites. That convergence is strong signal for the stack. The GPT-6.1-sol cross-judge scored candidate 2 at 28/30 and candidate 1 at 19/30. I agree candidate 2 is the better base, because its research is current and its state model is better:

- semantic dock placements
- per-object storage keys
- one session owning both gestures and layout
- explicit segmentation of occluders

Candidate 1 also had two concrete faults:

- Its single-blob read-modify-write loses concurrent edits from two tabs.
- Its version facts were stale (it said Astro 6; the current release is 7.4).

**Grafted from candidate 1:**

- **CSS-side projection and z-index.** One formula serves no-JS, first paint and drag.
- **Inline pre-paint layout script.** Without it, saved positions flash from their defaults.
- **Alpha hulls generated at build.** These replace hand-authored hit polygons.
- **`was` aliases.** Renaming an object keeps visitors' saved positions.
- **Closed effect vocabulary with `when` and `say`.** Feature-side ambient reactions mean a drop with no rule still feels alive.
- **MPA navigation with zero JS on sub-pages.** It uses cross-document view transitions, `ObjectBadge` morphs, speculation-rules prerender and bfcache. This replaces candidate 2's ClientRouter + fade.

**Rejected:**

- **Candidate 1's global `#tag`/`*` rules table.** It is a second place where behaviour lives. Feature default reactions cover the "always do something" need without it.
- **Candidate 2's ClientRouter.** It ships router JS to every page to buy a fade.
- **Candidate 1's latency claims** ("a few ms", "bfcache restores exactly"). The judge correctly flagged them as overpromises, so they are reframed as best-effort.

**Verification:** I screened the result against `design-red-flags.md`:

- one list (registry)
- one owner per state (session, environment)
- internals blocked by lint
- no pass-throughs; `index` adds DOM policy
- one way to declare an interaction

The usage snippets type-check conceptually against the sketch's `ObjectSpec` and `Reaction`. Nothing is implemented yet, so nothing has run.

## Tradeoffs accepted

- We accept having no shaders (normal-mapped light, water displacement, bloom) in exchange for zero engine JS, a garden that's clickable before JS runs, and native a11y.
- We accept that the garden restarts its animations on forward navigation in exchange for zero-JS sub-pages. bfcache usually covers Back.
- We accept that Firefox gets neither the morph nor prerender in exchange for using only platform features.
- We accept inlining a small pre-paint script, which isn't separately cacheable, in exchange for no layout flash.
- We accept a short empty stage on load, about 30 ms on a repeat visit and as long as the images take on a first one, in exchange for no sprites popping in and no flash of the daytime scene at night.
- We accept the projection existing twice (forward in CSS, inverse in TS) in exchange for no-JS rendering. A test pins the two together.
- We accept authored occluder segments in exchange for correct depth without an engine.

## Alternatives considered

- **PixiJS behind the same `mountGarden`.** Better lighting, but it needs a poster plus a parallel link layer: two renderings that must agree. It stays the swap target.
- **A global interaction table (object | tag | * × feature).** Flexible, but behaviour gets split between the object entry and the table.
- **A garden that persists across navigation (ClientRouter or SvelteKit layout).** More surface and lifecycle policy for cosmetic continuity.
- **Persisting pixel coordinates.** Every resize or art re-export would break saved layouts.

## Open questions and risks

- **Decided:** the owner's weather and local time at a fixed place. Desktop only (garden scaled to fit the window, no touch policy). gql-tools is a bronze Antikythera mechanism.
- **Decided:** pixel art. The painted PixiJS prototype was removed.
- **Persistent state:** should interactions ever leave it (bonfire stays lit, book stays wet)? Today they don't. If yes, it goes in `session` under the same versioning.
- **Risk:** CSS strip animations can repaint large areas. Profile painted dimensions on a mid-range phone before final art.

## Next implementation step

Build one static slice of the camp: `scripts/art.ts` + `space.ts` + `Garden.astro` with three placeholder sprites, a split wall/tree, CSS projection and hulls, and no client JS. Measure first paint. Then add drag of a book onto the hammock with saved layout and a real `/virtues/` page.
