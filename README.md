# oryanm.github.io

The source of <https://oryanm.github.io>, an Astro site. The home page is the garden, the camp in the clearing. It is an isometric pixel-art scene, and ten of its objects link to the other pages, such as the blog, the links page and the guest book, and to a few projects elsewhere. The frog can be moved around the garden or dropped in the pond.

A push to `master` builds the site and deploys it to GitHub Pages. The workflow is `.github/workflows/deploy.yml`.

Posts are Markdown files in `src/content/blog/`. A post that draws its charts and tables with Astro components is an MDX file instead, and its components are in a folder of `src/components/`. In a post's front matter, `lang` names the language of a post that is not in English, and `heading` is the title its own page shows when that differs from the title in the list. `page` lists a page from elsewhere on the site as a post, as `virtues.md` does for the Atlas. That file holds only front matter, and its row opens the page at that path.

The blog and the links page wear the forest look, which is dark only and takes its colours from the darcula-forest theme. `src/layouts/Forest.astro` is its shell, and `src/forest/` holds its styles and parts. Its fonts are in `public/fonts/`, each beside its licence. `src/forest/darcula-forest-color-theme.json` highlights the code in a post. It is a copy of the VS Code theme that the darcula-forest generator writes, so copy it again when the theme changes. The links are data in `src/links.ts`. The other pages keep the plain look of `src/layouts/Base.astro`, except the about page and the virtues page.

The about page types a script out a character at a time, in two voices, then goes back to the garden. The words are data in `src/about/script.ts`, `src/about/timeline.ts` turns them into timed frames, and `src/about/player.ts` draws the frames. `src/about/crt.ts` shows them on a curved CRT, which it draws in WebGL, and without WebGL, with one drawn in software, or in Firefox before 116, the page stays flat. On the way there the garden's picture tears, or fades to black where the browser can't animate from page to page. A click, Space or the right arrow finishes the part being typed. `about-voice.md` tells how the two voices talk and where the timings come from. With JS off, or under reduced motion, the whole script shows at once and the page stays. `scripts/glass-tty.py` builds its font, and draws into it the characters that the original lacks.

The virtues page is the Atlas of the Virtues. Its text is in `src/content/virtues/`, an MDX file for each section, and `src/content/virtues/dossiers.ts` for the virtues on the wheel. `short` in a section's front matter is its name in the phone's menu, and `id` is its anchor. Blank cells at the end of a table's row join the last filled one, so write — for an empty cell. The page's code, styles and drawings are in `src/virtues/`. There `gilt.js` and `gilt.css` draw its gold lines and the light that follows the pointer. Some words are there too: those inside a drawing, which are each placed by hand, the keys of the wheel and the crystal, and the labels of the wheel and the index.

The guest book is an open book over the garden, not a page of its own. `src/renderers/pixel/Garden.astro` draws the garden for both `/` and `/guestbook/`, and on `/guestbook/` it draws the book, `src/components/guestbook/Book.astro`, open over it, so it shows with JS off. On `/` a short press on the mailbox opens the same book in place and moves the address to `/guestbook/`. Back, Esc, the close mark and a click beside the book shut it. The book reads and takes signatures through a Cloudflare Worker over a D1 database. Its code, and how to deploy it and approve entries, are in `guestbook/`. The book finds the worker at `guestbook` in `src/site.config.ts`.

The site used to be a Jekyll blog. `src/legacy.ts` maps each URL that moved to its new page, and the build writes a redirect stub at each of those old paths. The tag `jekyll-final` is the last Jekyll commit.

The rest of this README describes the garden's core, which does not depend on a renderer. The pixel renderer (DOM and CSS sprites) draws it on the home page, `/`. `design.md` keeps the problem, the decisions the design depends on, and the tradeoffs accepted for them.

## Run it locally

[mise](https://mise.jdx.dev) provides the toolchain. `mise.toml` pins Node 24 and pnpm, so a Node upgrade can't leave you without pnpm.

```sh
mise trust && mise install   # once: installs Node and pnpm
pnpm install
pnpm dev                     # http://localhost:4321/
```

Without mise, use Node 24+ and `corepack enable`, which picks up the pnpm version from `packageManager` in `package.json`.

```sh
pnpm check        # everything CI runs on every PR: types, vitest, build, then the browser checks
pnpm test         # vitest
pnpm build        # astro build; fails if a registry href to this site has no page
pnpm preview      # serve the build
pnpm astro check  # types
pnpm verify       # build, then drive the garden in Chrome; the checks are in verify/
pnpm shot --time night --weather snow --size 390x844   # build, then screenshot one state; --help lists the flags
```

`pnpm verify` and `pnpm shot` serve the build on a free port and start their own headless Chrome, and both stop when they finish. They and `pnpm check` use the installed Google Chrome. Set `CHROME` to a browser binary to use another, and `DIST` to check a build in another folder than `dist/` with `pnpm exec playwright test`.

To bump pnpm, change the version in both `mise.toml` and `package.json`.

## What the core owns

| Module | Owns |
|---|---|
| `src/garden/definition.ts` | The registry: 11 objects, their interactions, `compileScene` |
| `src/garden/world.ts` | The authored layout in tiles: the camp's ground (`courtyard`), walls, features, forest |
| `src/garden/session.ts` | Layout, gestures, drop resolution, `localStorage`, cross-tab merge |
| `src/garden/environment.ts` | Weather and clock at the owner's place, debug overrides |
| `src/garden/space.ts` | Projection, legality, CSS helpers |
| `src/garden/art.ts` | The art contract each style must satisfy |
| `src/garden/projection.css` | Forward projection and depth from `--u/--v` |
| `src/garden/wildlife.ts` | The animals that visit: the path each one takes through the forest, when the next comes, and how it looks at each moment |

Import from `src/garden` (the `index.ts` barrel) and `src/garden/projection.css` only. `boundary.test.ts` fails on any other import from outside `src/garden`.

## Core API

```ts
import {
  scene, transitionName,                                 // registry
  openSession, whereIs, targetAt, prePaintScript,        // layout state
  watchEnvironment, deriveEnvironment, parseOverride,    // weather and time
  TILE, WORLD, toGrid, toScreen, uv, setUV, worldVars,
  checkArtSet, requiredClips, WALL_SPRITE,
} from '../garden';

openSession(scene, onChange: (s: Snapshot, o?: Outcome) => void): Session
  // Session = { read(): Snapshot; send(c: Command): void; dispose(): void }
  // Snapshot = { layout: Record<ObjectId, Placement>; gesture: Gesture; persistent: boolean }
  // Placement = { kind: 'ground'; at: UV } | { kind: 'docked'; feature: FeatureId }
  //   | { kind: 'with'; object: ObjectId }
  // Outcome = { object; placement; clip?; feature?; host?; featureReaction; message }
  // Command =
  //   { type: 'begin'; object } | { type: 'preview'; at: UV } | { type: 'finish'; at: UV; env }
  //   | { type: 'cancel' } | { type: 'arrange'; object; to: FeatureId | UV | { object }; env } | { type: 'reset'; object? }
whereIs(scene, snapshot, id): UV         // drag preview while moving, else the placement's point; a guest moves with its host
targetAt(scene, layout, id, at)          // the object or feature that `id` would land on there
watchEnvironment(cb: (e: Environment) => void): () => void
toGrid({ x, y }): UV                     // world px (unscaled) → tiles; toScreen is the inverse
prePaintScript(scene): string            // inline script body that applies saved positions
checkArtSet(set: ArtSet): string[]       // [] means the set satisfies the contract
```

`scene` has `objects`, `features` (by id), `featureIds` (highest priority first), `world` (`courtyard`, `walls`, `forest`), and `ground`, the camp's walkable square (`world.courtyard`) less every feature's polygon. Each feature names the `sprite` it is drawn with, which is its own id except for the two benches by the fire, which are both `log`. Every position is in tiles (`UV`). The world box is `WORLD.w` by `WORLD.h` (1920 by 1130) world pixels at scale 1. The camp is 24 by 24 tiles, and the meadow of the clearing runs on past its two front edges. The pixel renderer fills the two side corners and the front one with trees, so the clearing looks round. The ground under those trees stays walkable.

## Mount a renderer

Render objects with a destination as anchors so the links work before JS runs. The frog has `href: null` and uses a focusable image for keyboard movement.

```astro
---
import { scene, uv, worldVars, homeOf, standsAt, prePaintScript } from '../../garden';
import '../../garden/projection.css';
---
<div class="garden-world" data-garden style={worldVars()}>
  {scene.objects.map((o) => {
    const Piece = o.href ? 'a' : 'div';
    return (
      <Piece class="piece object" data-object={o.id} aria-label={o.label}
        {...(o.href ? { href: o.href } : { role: 'img', tabindex: 0 })}
        style={uv(standsAt(scene, homeOf(o)))} />
    );
  })}
</div>
<script is:inline set:html={prePaintScript(scene)} />
```

The pre-paint script must come after the objects. It sets `--u/--v` on each `[data-object]` from storage before first paint.

Each renderer supplies its own scale rule in CSS. `projection.css` scales `.garden-world` by `--scale`, which defaults to 1. The pixel renderer's rule is in `src/renderers/pixel/pixel.css`. `.stage` is a size container, and `.pixel-garden` computes `--scale` from its width and height, so the scale is right before any script runs and with JS off. It is a whole number and at least 1. A window smaller than the garden at scale 1 scrolls over it, starting in the middle. The scale holds in browsers with container units, `round()` and `atan2()`. Elsewhere the pixel renderer falls back to 1.

Then, in client JS, each renderer does these things:

1. Open the session with `openSession(scene, render)`. Dispose it on `pagehide`.
2. Turn pointer input into commands. Convert the pointer to unscaled world pixels, then call `toGrid`. Subtract the grab offset so `at` is the object's foot. Send `begin` after 6 px of movement (a shorter press follows the link if the object has one). Send `preview` on each move, then `finish` or `cancel`.
3. Draw from the snapshot. Put each object at `whereIs(scene, snapshot, id)`. With CSS, call `setUV(el, at)`. On a canvas, use `toScreen(at)`.
4. Play each `Outcome`. The object plays `clip` and the feature plays `featureReaction`. While an object is `with` a host, the host shows the `hostClip` of their rule in `meets`. Announce `message` in an `aria-live` region. Effects never move anything; the snapshot is already final.
5. Subscribe with `watchEnvironment(apply)`. Map `phase`, `light`, `weather`, `particles`, and `lightning` to the look. Pass the latest `Environment` as `env` in `finish` and `arrange`, because interaction rules use `when: 'day' | 'night' | 'wet' | 'dry'`.
6. Offer keyboard arrange. For a focused object, list `scene.featureIds` and send `{ type: 'arrange', object, to: featureId, env }`. List the objects it `meets` after them, and send `to: { object }`.

## Projection and depth

`projection.css` positions every `.piece` from `--u/--v` and sorts it by foot depth. The other variables are `--px/--py`, the sprite pivot in px, `--layer`, and `--sort`, which moves a piece that many hundredths of a tile ahead in depth. Set `--layer: -1` on the walls, so they draw behind every piece. A canvas renderer sorts by `u + v` the same way. `space.test.ts` evaluates the CSS formulas and checks them against `toScreen`.

## Art contract

Each style exports an `ArtSet`, one `SpriteArt` per `SpriteName`. A missing sprite is a type error.

```ts
type SpriteArt = {
  frame: { w; h };      // displayed size in world px at scale 1
  pivot: { x; y };      // foot point inside the frame
  hull: string;         // CSS polygon() in frame px, the hit area
  clips: Record<string, { url; frames; frameMs; loop; hull? }>;  // each url is a horizontal strip
};
```

Sprite names are the object sprites (`papers`, `door`, `sapling`, `radio`, `stump`, `automaton`, `antikythera`, `book`, `mailbox`, `man`, `toad`), the feature sprites (`treeHouse`, `pond`, `hammock`, `bonfire`, `well`, `tent`, `log`), and the scenery sprites `wall`, `wallWorn`, `wallBroken`, `wallRubble` and `forestTree`. `requiredClips()` lists the clips each sprite needs: `idle`, plus every interaction clip for objects, plus the reaction clip for features. Add a test that asserts `checkArtSet(yourSet)` returns `[]`.

Each wall segment has a `wear`, and `WALL_SPRITE` names the sprite for it: `whole` is `wall`, then `worn`, `broken` and `rubble`. Each is drawn along u with its near end toward the tree corner. Mirror it for segments with `axis: 'v'`. A gap in a wall is a segment that is not in `world.walls`. The log is drawn lying along u. Mirror it for a bench with `axis: 'v'`.

## Visiting animals

An animal fades in somewhere in the forest round the camp, walks a few steps, rests for a while, walks on and fades out. It never enters the camp, nor the meadow within two tiles of its two open edges, which reads as part of the camp. Trees often hide part of it, and sometimes all of it. Nine animals visit, each as often as any other: a fox, a buck, a bunny, a beaver, a boar, a raccoon, a wolf, a bear and a squirrel. The fox sits down to rest and the buck lowers its head to graze. The bunny hops, and lands from its last hop already seated, so it has no clip between the two. The beaver pulls a twig out of the grass as it sits, nibbles it, and puts it back as it gets up. The squirrel hops, picks a cone up out of the grass as it sits, nibbles it, and puts it back as it gets up. The boar, the wolf and the bear step into a stand before they rest. The boar roots in the grass, the wolf looks round, and the bear sniffs the grass and the air. The raccoon rests in the pose its walk ends on, and sniffs about. The beaver's and the raccoon's strides are the shortest, so they take more of them, to go about as far as the fox. There is never more than one.

The clock decides when an animal comes, not the page. Each three minutes of the day has one visit, which begins at some moment in the first 100 seconds of them. `visitAt(now)` works out the animal, its path, when it comes and how long it rests from the time alone, so everyone sees the same animal at the same moment. A page opened during a visit fades the animal in where it is by then.

Press `v` on the garden to bring a visitor now, on a fresh path, in place of any that is there. An animal brought by `v` or by `?visit` rests for the least time its species does, so its whole visit is known beforehand. Each visit has a seed, a whole number that stands for its path. The page writes it on the animal's element as `data-visitor-seed`, so you can bring a path you saw again. `pnpm shot --visit deer:7 --at 15` shoots the garden 15 seconds into the deer's visit of seed 7, and `--mark` adds the dashed box that `&mark` draws. The species and seed together determine the path.

Animals are not garden objects. They can't be dragged or linked, nothing about them is saved, and `ArtSet` does not list them. `src/garden/wildlife.ts` holds a table of the species, `wildlife`, and a table of where an animal may go, `ROAM`. `wander(species, rng, inTheWay)` makes a path by the rules in `ROAM`, and `hauntOf(visitor, inTheWay)` makes the one a seed stands for. The path keeps out of the camp and that meadow, and off the walls, the live trees and whatever the renderer passes as in the way. It is a `Haunt`, which is a starting point and a list of steps: a walk toward +u or +v, one rest, and another walk. A change to `ROAM` or to the woods can give every seed a new path, and a change to a species' `stride` or `loops` can give each of its seeds one.

`planVisit` turns a haunt into a timeline, and `poseAt(visit, ms)` gives the position, clip, frame, mirroring and opacity at any moment. Draw only from `poseAt`. Under reduced motion, pass `still: true`, and the animal fades in at its rest spot and holds one frame.

The pixel renderer passes the foot of every tree, shrub, rock and log outside the camp's square, live and painted, as in the way. `src/renderers/pixel/thicket.ts` lists them. `src/renderers/pixel/visitor.ts` draws the animal on a small canvas and cuts the shapes of the nearer painted trees out of it, because the page can't sort an element between two trees of one woods layer. The canvas extends equally far on both sides of the animal's foot. Its half-width is the distance from the foot to the farther edge of the frame, so the buck's antlers fit even when the sprite is mirrored.

A walk is a whole number of loops of the walk clip, so the place where an animal rests follows from its starting point, its `stride` and its loops. `restSpot` computes it.

To add a species, do the following:

1. Draw its sprite with the nose to +v, and add it to `extras` in `art/pixel/scenery.mjs`. It needs an `idle` clip for its rest and a `walk` clip if it walks. Every animal's strips are built from a 3D model, as `.claude/skills/blender-sprite/SKILL.md` tells, and carry their own shadows. The fox's model is in that skill's examples. The others' are not in this repo. A sprite's foot need not be in the middle of its frame.
2. If it has a clip that takes it from standing to resting, name that clip in `settle`. An animal whose walk ends on the first frame of `idle`, as the bunny's hop and the raccoon's walk do, needs none. Its first frame is the pose the walk begins on, and its last is the first frame of `idle`. The clip plays backwards when the animal gets up.
3. Add its row to `wildlife`. If its stride is short, give it `loops` too, so that its shortest walk is longer than its body. Then shoot a few seeds on each side of the camp, at rest and on the way.

## Links to the owner's home

Press `q` on the garden to point the stump and the radio at the owner's home addresses, which only work on the owner's network. The two hop, outlined in gold. Press it again to undo it, and they shake, outlined in blue. The browser remembers the choice in `localStorage`, so each browser has its own. The addresses are in the page's code, so this hides nothing and protects nothing. `src/renderers/pixel/homeLinks.ts` does it.

## Debug parameters

Add these to the garden URL, `/`, to force a look:

- `?time=dawn|day|dusk|night` or `?time=HH:MM` (the owner's local time)
- `&weather=clear|cloud|rain|snow|fog|storm`
- `&visit=fox`, or `deer`, `bunny`, `beaver`, `boar`, `raccoon`, `wolf`, `bear` or `squirrel` in place of `fox`, or any of them with `:<seed>`, such as `&visit=deer:21`, brings that animal once the stage shows. A species alone takes a fresh path, and a seed always gives the same one. With `visit` in the address, no other animal comes by itself, so `&visit=none` keeps them all away. The browser checks and `pnpm shot` use it.
- `&mark` draws a dashed box round every visiting animal, labelled with its species and seed. Nothing hides the box, so it finds an animal that the trees hide. It marks the ones `v` brings and the ones that come by themselves too.

`watchEnvironment` reads the time and the weather, and reports `source: 'debug'`.

## Weather

The garden shows the weather at the place in `src/site.config.ts`. The browser calls Open-Meteo directly and caches the reading in `localStorage`. A reading is fresh for 15 minutes and usable for 6 hours. Open-Meteo data is CC BY 4.0, so the site has to credit it. That credit and the tilesets' are on the about page, `src/pages/about.astro`.

## What is not in this repo

Three paths stay on the owner's machine, and `.gitignore` lists them: the image-generation work in `art/imagegen/`, the raw tree-house picture `art/midjourney/in/treehouse.png`, and the check screenshots in `screenshots/`. `node scripts/pixel/build-art.mjs` needs none of them. The current tree house is drawn in `art/pixel/tree-house.mjs`. To recreate the earlier cutout, `scripts/pixel/cut-treehouse.mjs` needs the raw picture, or a path to one as its first argument.

## Credits

- The build reads two tilesets from OpenGameArt, both under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). `art/tilesets/outside.png` is the [Isometric 64x64 Outside Tileset](https://opengameart.org/content/isometric-64x64-outside-tileset) by Yar, unchanged. `art/tilesets/outside-extra.png` is a modified copy of the [Modified Isometric 64x64 Outside Tileset](https://opengameart.org/content/modified-isometric-64x64-outside-tileset) by darkrose, which is itself based on Yar's original. `art/pixel/tileset.mjs` cuts pieces from both sheets. The spruces take their frame and pivot from the first sheet's spruces, and with the sheets present the build plants the drawn forest, not its plainer painted one. `build-art.mjs` lays every piece out in `art/tilesets/preview.png`, and `scripts/pixel/cut-treehouse.mjs` takes the first sheet's oak.
- Weather data is by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
