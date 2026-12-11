# Tech stack research: isometric walled-garden personal site

Researched 2026-10-31. Two independent runners (Opus, GPT-6.1-sol) both ranked the same option first. A GPT-6.1-sol cross-judge checked the versions and bundle sizes below against primary sources. Full runner reports are in `/tmp/arena-garden/candidate-{1,2}/`.

## The fact that drives the ranking

The scene is small: 9 draggable objects, 7 features, walls and a forest, under ~40 sprites. Engines earn their cost with thousands of sprites, shaders, or physics. You have none of those. The hard requirements are instead "instant", "clicking opens a real page", and drag/drop. On those, the browser's own DOM is already a good 2D sprite engine. It gives you:

- real `<a href>` links that work before any JS loads
- hit-testing, focus and screen-reader support
- a first paint that is already clickable

## Ranking

| # | Stack | Engine JS (gzip) | Wins on | Main risk |
|---|---|---|---|---|
| **1** | **Astro 7.4 static MPA + DOM/CSS sprites + one Canvas2D particle overlay, vanilla TS. Any static host.** | **0** (garden controller budget ≤20 KiB) | Garden is visible and every object is a working link before JS. No engine download. Idle loops are CSS `steps()` with no JS per frame. Sub-pages are plain static HTML. | Visual ceiling: no shaders, so no per-pixel/normal-mapped light, water displacement or Spine skeletons. Painted scenery has to be cut into occluder segments. |
| 2 | Astro + **PixiJS 8.22** island, over a static poster image plus a link layer | 231 KiB (full ESM; tree-shaken builds are smaller) | Best 2D lighting: filters, blend modes, light maps, particles. This is the **swap target if the art goes painted/anime with dynamic light.** | Poster→canvas handoff, so the scene is rendered twice and a11y lives in a parallel DOM that can drift. Plus GPU setup cost. |
| 3 | Astro + hand-written **Canvas2D** renderer | 0 | Small, one painter-ordered draw list, easy particles | You rebuild hit-testing, focus and an event scene graph for 9 objects. That's the DOM's cost without its benefits. |
| 4 | **SvelteKit 3** (prerendered) with the DOM garden kept alive in the root layout | Svelte runtime + router | The garden keeps animating across navigation | Every page pays for hydration and the client router. The payoff is cosmetic once cross-document view transitions and bfcache exist. |
| 5 | **three.js r187** (or Threlte / R3F) with an orthographic camera | 190 KiB (core + WebGL module) | Real lights, shadows, fog, and a z-buffer for depth | Fights the "2D drawn" brief: lighting on billboards looks off and the art pipeline becomes 3D. Same poster/a11y problem as #2. |
| 6 | **Phaser 4.2.1** | 344 KiB | Drag, drop zones, tweens, atlases and Light2D all built in | It's a game engine that owns the screen. Sub-pages become scenes or full exits, a11y is minimal, and the load budget is gone. |

Not ranked:

- **Excalibur:** still 0.x.
- **KAPLAY v4000:** still alpha.
- **Next 16.4:** a React runtime that adds nothing here.
- **Plain Vite SPA:** gives up prerendered sub-pages unless you rebuild Astro.

**Why #1 wins:** it is the only option where "instant" is structural rather than a loading trick. First paint is HTML + CSS + one atlas image, and it is already interactive. The renderer sits behind `mountGarden(root)`, so if the art direction later needs shaders, you swap in #2 without touching the registry, rules, layout or weather modules.

**When to switch to #2:** the art prototype needs per-pixel lighting, many masks, or hundreds of moving elements. More scenery alone isn't a reason; flatten static forest layers first.

## Weather and time

| Choice | Why |
|---|---|
| **Open-Meteo** `/v1/forecast` | No API key, CORS-enabled, free for non-commercial use (10k calls/day). CC BY 4.0, so a footer attribution is required. WMO weather codes map cleanly to sky and precipitation. |
| **Fixed owner location, called from the browser** (decided) | The garden shows the owner's weather and local time, so lat/lon/timezone live in `site.config.ts`. Open-Meteo allows CORS and rate-limits per IP, so no server is needed. |
| Client SWR in localStorage | Return visits paint the correct weather on the first frame. First visits get the correct time of day immediately (local clock + sunrise/sunset), and the weather fades in about 1 s later. |
| Avoid | `navigator.geolocation` on landing (permission prompt), and ipapi / ip-api / ipwho.is (quotas, HTTP-only free tiers, leaking visitor IPs). |

## Art pipeline

| | Pixel art (fits #1 perfectly) | Anime / painted (pushes toward #2) |
|---|---|---|
| Authoring | Aseprite, one file per sprite, **tags = animation names** (`idle`, `splash`, `nap`) | Krita / Clip Studio layered masters. Animate small sublayers (water glints, flame, fabric, leaves) instead of repainting whole frames. |
| Export | `aseprite -b --sheet --data --list-tags` → strip PNG + JSON | Layers → `sharp` → AVIF/WebP |
| Build step | Generates typed sprite metadata: frames, tags, pivot, **alpha-hull hit polygon**, CSS keyframes | Same metadata, plus emissive/light masks |
| Scaling | Integer scale only, `image-rendering: pixelated` | `srcset` 1x/2x |

Either way, the art contract is fixed up front: camera angle (2:1 dimetric), tile size, foot pivots, footprint polygons and light direction. Tall scenery (walls, trees, tree house) is split into back and front segments so moving props can pass behind it.

## Sources

- Astro 7.4 (2026-10-15), 7.0 with Vite 8 (2026-06-22): https://astro.build/blog/
- PixiJS 8.22.0 (2026-10-01): https://github.com/pixijs/pixijs/releases
- Phaser 4.2.1: https://github.com/phaserjs/phaser/releases
- three.js r187: https://github.com/mrdoob/three.js/releases
- SvelteKit 3: https://svelte.dev/blog/sveltekit-3-is-here
- Bundle sizes: gzip-9 of the jsDelivr production builds, measured by runner 2 and reproduced by the judge
- Cross-document view transitions: https://developer.chrome.com/docs/web-platform/view-transitions/cross-document · https://caniuse.com/cross-document-view-transitions
- Speculation Rules prerender: https://developer.chrome.com/docs/web-platform/prerender-pages
- Open-Meteo terms and docs: https://open-meteo.com/en/terms · https://open-meteo.com/en/docs
- Cloudflare geolocation: https://developers.cloudflare.com/workers/examples/geolocation-hello-world/
- Aseprite CLI: https://www.aseprite.org/docs/cli/
