# Files, functions and options

Contents: [build command](#build-command), [space and units](#space-and-units), [model.py](#modelpy), [sprite.mjs](#spritemjs), [passes](#passes), [outputs](#outputs), [clips](#clips)

## Build command

`node .claude/skills/blender-sprite/scripts/build.mjs <dir> [flags]`

| Flag | Effect |
|---|---|
| `--repo <root>` | The site's repo. The default is the git root of the current folder. |
| `--pixels` | Skip Blender and reuse `<dir>/passes/`. |
| `--passes cycles` | Render the passes with Cycles. The default is `raycast`. |
| `--save-model` | Also write `passes/model.blend`, or one in each layer's folder. |
| Any other flag | Goes to `model.py`, which reads it with `arg('--flag', default)`. |

`$BLENDER` sets the path to Blender. The scripts were tested with Blender 5.2.2 and Node 24. The build fixes Blender at six threads, because another count changes a few rounded values.

## Space and units

- z is up and the ground is z=0.
- The camera looks from +x and -y, at 45°. A model that faces -y faces the lower left of the screen.
- One unit is `scale` sprite pixels across the screen. A height of h shows as h × `scale` × cos(`elev`) pixels.
- The light comes from the screen's upper left.
- `elev=30` gives the tile's 2:1 footprint. The fox uses 27.

## model.py

Start with `from sprite3d import *`. It also brings in `np`, `bpy`, `bmesh`, the `math` functions and the `mathutils` classes.

| Shape on `Sculpt()` | Makes |
|---|---|
| `sweep(rings, part)` | A closed skin through rings of points |
| `upright(rows, part, side=1)` | A sweep up z from rows of `(z, x, y, half_width, half_depth)`. `side=-1` mirrors it in x. |
| `lathe(profile, part, at, rot, shape, cols)` | `(radius, z)` rows turned round an axis |
| `tube(path, part, cols, twist)` | A round-ended tube through `((x, y, z), radius)` rows |
| `ellipsoid(at, radii, part, rot)` | An ellipsoid. `rot` is a 3 × 3 matrix. |
| `box(low, high, part)` | A box |
| `mesh(me, parts)` | A Blender mesh, with one part code or one for each face |

`C` and `S` hold the cosine and sine of the 48 points round a ring, so `xyz(x+w*C, y+d*S, z)` is one ring. `curve(rows, steps=6)` puts a smooth line through rows before a sweep, with `steps` points for each row. `yaw(deg)` is a rotation about z.

`Metaballs()` has `ellipsoid(at, radii, part, rot, k)`, where `rot` is three angles in degrees, `chain(rows, part, gap)` for a tube of `(x, y, z, radius)` rows, and `add_to(sculpt)`.

`load_glb(path)` returns a bmesh of height 1. `geodesic(bm, seeds)` measures distance along the skin. `bend(bm, weight, pivot, deg, axis)` poses it without a rig.

| Finish | Result |
|---|---|
| `fuse(sculpt, voxel=.135, smooth=.88, iterations=41)` | One closed skin. It fails if a piece floats free, unless the piece is a crumb. See [clips](#clips). |
| `join(sculpt, sharp=40)` | Separate volumes, with an edge wherever faces meet at more than `sharp` degrees |

`smooth` and `iterations` set how far `fuse()` rounds the skin off. The defaults come from the fox and blend its joints. The tortoise uses `smooth=.6, iterations=8` to keep the edge of its shell.

Both return a body. Set `body.co` to move its points, with `body.normals` to push along. The fox makes its fur this way.

`render(body, mark, frame, pivot, scale=1, elev=27, anchor=(0,0,0), colors, landmarks, layer='', ao_distance=5.5, ao_samples=48)`

- `mark` gives each point a material code from 1 to 255. It is a `{part: material}` dict or a function `mark(points, parts, normals)`. The points are in final model space, so undo your own turn first.
- `anchor` is the model point that lands on `pivot`. The pivot counts from the frame's top left corner, so the middle of row 96 is 96.5.
- `colors` sets the colour of each material in `turnaround.png` and `beauty.png`. Without it they use false colours.
- `landmarks` names model points, so `sprite.mjs` can find their pixels.
- `layer` writes the passes to a subfolder, one for each camera.

## sprite.mjs

The default export is a function that gets `{ P, clamp }` and returns these options.

| Option | Default | Meaning |
|---|---|---|
| `materials` | required | Colours by material code. See the next table. |
| `shadows` | one ellipse under the model's foot | A list of `[x, y, rx, ry, strength]` in 1x pixels. For a clip it may be a function, see [clips](#clips). |
| `shade` | the fox's | `({ sun, lambert, nx, ny, nz, ao, scale, material })` to a level from 0 to 1 |
| `cover` | 0.48 | The share of a pixel that the model must fill |
| `sharpen` | 0.32 | How far a pixel moves away from its neighbours' mean |
| `kin` | 2.5 | The depth gap, in model units, past which a neighbour doesn't count for `sharpen` |
| `crease` | 2.9 | The depth gap, in model units, that darkens a pixel behind another part |
| `creaseDrop` | 1 | How many ramp steps a crease darkens |
| `clean` | `false` | Trim 1 px spurs, fill 1 px notches and drop stray pixels |
| `tidy` | none | `{ materials, spurs, sideways }`, at 1x only. A lone pixel of a listed material joins what surrounds it. A part in `spurs` loses a pixel held by one side. A part in `sideways` keeps such a pixel when it points up, as an ear tip does. Use it for a clip, where a lone pixel blinks. |
| `rim` | none | `{ material: colour }`. The outline round that material takes this colour, in place of the outline pass's darkened one, which turns cream slate. |
| `outline` | 0.38 | The outline's brightness, as `selout`'s `k` |
| `glint` | none | `{ material, min, color }`. At 1x, a pixel with at least `min` subpixels of `material` takes `color`. A 1x pixel has 64 subpixels. Give that material an `at1x`. |
| `detail` | none | `(img, { scale, at, solid, motion })`, called before the outline. `at(name)` is a landmark's pixel, and `solid(x, y)` tells whether the model covers a pixel. `motion` is set for a frame of a clip. |
| `layers` | one | Layer names, from back to front. Each is a subfolder of the passes, as `layer` in `model.py` writes them. |

| Material option | Default | Meaning |
|---|---|---|
| `ramp` | required | Colours from dark to light |
| `level` | an even spread | A light level to a step on the ramp, rounded and clamped for you |
| `min` | 0 | The darkest step that shading may use |
| `match` | none | `{ sprite, frame }` in place of `level`. It spreads the ramp as the first `frame` columns of the site's picture `<sprite>` do, a PNG or a WebP under `public/art/pixel/`. |
| `weight` | 1 | How much each subpixel of the material counts in the vote for a pixel. Raise it for an eye or a nose. |
| `at1x` | itself | The material it counts as at 1x |

`kin` and `crease` fit the fox, which is about 45 units tall. Lower them for a smaller model. The tortoise is about 20 units tall and uses 1.6 for both.

## Passes

Each PNG in `passes/` has 8 × 8 subpixels for each sprite pixel, and alpha 0 or 255.

| File | Holds |
|---|---|
| `id.png` | R is the material code and G the part code |
| `normal.png` | Right, up and toward the viewer, each as `(n + 1) × 127.5` |
| `depth.png` | R is whole units and G the fraction. Larger is farther. |
| `light.png` | The sun's share, with hard cast shadows |
| `ao.png` | The share of open sky. The ray caster counts the ground and Cycles doesn't. |
| `beauty.png` | A shaded preview. The pixelizer doesn't read it. |
| `turnaround.png` | The model from four sides |
| `meta.json` | The frame, pivot, sun, footprint and landmarks |

## Outputs

| File in `out/` | Holds |
|---|---|
| `<name>-1x.png`, `-2x.png`, `-4x.png` | The sprite with its shadow |
| `<name>-strip.png` | The 1x sprite without its shadow, for `art/sprites/` |
| `scales.png` | The three sizes side by side |
| `garden.png` | The 1x sprite on the lawn at 5x zoom, between the statue and the man |

## Clips

`node .claude/skills/blender-sprite/scripts/animate.mjs <dir> [flags]`

| Flag | Effect |
|---|---|
| `--repo <root>` | The site's repo. The default is the git root of the current folder. |
| `--clip <name>` | Render that clip alone. |
| `--only 3,4` | Render those frames alone. |
| `--pixels` | Skip Blender and reuse `<dir>/passes/`. |
| `--jobs 6` | How many frames render at once. |
| `--look` | Also save `out/<clip>-look.png`, the shaded previews side by side, of the front layer when `sprite.mjs` names `layers`. It needs ImageMagick. |

The GIFs need ffmpeg, and without it the build stops at the first GIF, before it writes `handoff/`. The strips are only joined once every frame of a clip has its passes, in `passes/<clip>/<frame>/`.

`clips.mjs` has one default export:

| Key | Meaning |
|---|---|
| `clips.<name>.frames` | How many frames `model.py` renders, numbered from 0 |
| `clips.<name>.ms` | How long each frame of the strip shows |
| `clips.<name>.loop` | Whether the clip loops |
| `clips.<name>.play` | Which rendered frame each frame of the strip shows, so a clip can hold or repeat one. The fox's idle renders 7 frames and plays 60. The default is each frame once. |
| `clips.<name>.stride` | For a walk, the tiles that one loop covers |
| `scene` | Optional. `{ size, start, drop, play }` for `sequence.gif`: the patch of lawn's size, where the animal first stands on it, how far down the screen a tile goes at the model's `elev`, and the clips in order. `-sit` plays `sit` backwards. The animal walks toward +v, left and down. |

`model.py` reads `arg('--clip')` and `arg('--frame')` and renders that one frame. Every frame of every clip has the same `frame` and `pivot`. These are for clips:

| In `model.py` | Does |
|---|---|
| `body.pose(points)` | Moves the skin for this frame. `mark()` and the part lookup still get the points from before the pose, so the markings travel with the body. |
| `sculpt.data` | One row of numbers for each vertex of the volumes, set before `fuse()`. |
| `body.carried(points)` | For each point, the nearest volume's part, its `data` blended across that face, and the gap from the volume to the point. Use it to paint a body whose volumes were posed before the fuse. |
| `OUT/'motion.json'` | Optional. Whatever the frame's colours and checks need. `sprite.mjs` gets it back as `motion`. Its `paws`, `{ name: [x, y, lift] }` in 1x pixels, are checked for sliding in a clip with no `stride`. |

`fuse()` drops a piece with less than a thousandth of the vertices and prints a `WARNING` line for it, because a moving joint can leave a crumb.

In `sprite.mjs`, `shadows` may be a function of `{ clip, frame, motion }` that returns the list, so that the shadows move. Use one function for every clip, or the shadow pops at a seam. In a clip the build also drops the lone dots of a shadow's edge, which would twinkle.

| File in `out/` | Holds |
|---|---|
| `<name>-<clip>.png` | The strip at 1x, with its shadows. Also in `handoff/`, with `clips.json`, `sheet.png` and `sequence.gif`. |
| `<name>-<clip>-bare.png` | The strip without shadows |
| `<clip>-sheet.png`, `<clip>-sheet-fine.png` | Every rendered frame at 4x zoom, and at 4x scale |
| `<clip>.gif`, `sequence.gif` | The clip, and the clips of `scene.play` in a row on the lawn |
| `sheet.png` | Every frame of every strip |
| `clips.json` | Each clip's frames, time and loop, and a walk's `stride` |
