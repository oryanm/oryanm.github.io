---
name: blender-sprite
description: 'Make a pixel-art sprite for the garden (oryanm.github.io) from a 3D model: sculpt it in headless Blender with Python, ray-cast its surface data, then turn that into 1x, 2x and 4x sprites on the site''s palette, or into the strips of an animated clip such as a walk, a sit or an idle. Use when asked to model, sculpt or render a garden object, animal, figure or statue in 3D or Blender, to turn a .glb or other 3D model into a sprite, to redo a sprite so it looks less flat, to change a sprite that already has a model.py, or to animate an animal or give it a new clip. Use it for "3D to 2D", "Blender sprite", "voxel remesh" and "walk cycle", even when the request names only the object.'
---

# Make a sprite from a 3D model

This skill lives in the site's repo, and its examples, references and scripts are in this folder. Run every command from the repo's root.

It needs Blender and the repo's packages from `pnpm install`. Clips also need ffmpeg, and the build stops at its first GIF without it.

You write two files for each object. `model.py` builds the shape in Blender. `sprite.mjs` picks the colours. One command turns them into sprites and test sheets. An animal that moves gets a third file, `clips.mjs`, and a second command that builds every frame of its clips.

Draw in code in `art/pixel/` instead when the object is small and made of flat faces, such as a crate. A rendered crate got one flat shade for each face and looked pasted on, and its braces became a scribble at 40 px.

## Build the object

1. Copy the closest example to `screenshots/3d/<name>/`. Git ignores `screenshots/`, and the folder's name becomes the sprite's name. Start from `examples/tortoise/`, which is short, or from `examples/fox/` when the animal has fur. Check "Choose another path" first.
2. Use the photos you were given, or find two or three. Note the pose, the proportions and where each colour starts and stops. A moving subject gets one still pose first, and its clips after that pose is right. See "Animate it".
3. Pick the size and the direction:
	- To replace a sprite, copy its `frame` and `pivot` from `src/renderers/pixel/art.generated.ts`.
	- For a new sprite, use `scale=1`, so one unit is one pixel. Put `pivot` under the middle of the feet, and leave at least 3 px of frame on every side.
	- Measure against the man. He is 77 px tall, and his knee is about 18 px above the ground.
	- Turn the side that shows most toward the upper left light. A four-legged animal whose nose points to +x, the lower right, shows a lit flank. An animal that will walk faces -y instead, as "Animate it" tells.
4. Build the big volumes in `model.py`, with a part code for each and one plain colour for each material. Leave the markings and the fur for later. `references/api.md` lists every shape.
5. Build from the repo's root. A build takes 5 to 10 seconds.

	```sh
	node .claude/skills/blender-sprite/scripts/build.mjs screenshots/3d/<name>
	```

6. Open `passes/turnaround.png`, which shows the model from four sides. A model with layers has one in each layer's folder, such as `passes/figure/turnaround.png`. Fix the anatomy here, because the colours can't hide a wrong shape. Look for limbs that poke out through the body.
7. Paint the markings in `mark()`, then set each material's ramp in `sprite.mjs` from `P`, the palette in `art/pixel/palette.mjs`. After a change to `sprite.mjs` alone, add `--pixels` to skip Blender.
8. Open `out/scales.png` and `out/garden.png`. The second one puts the sprite between a statue and the man. Judge the 1x sprite, because 1x is what the site shows.
9. Find the worst defect and go back to the step that caused it. Stop when you can name the subject from the 1x sprite alone and no pixel looks stray.

Read `references/lessons.md` before your first model. It lists what stays readable at 1x and what gets lost.

## Animate it

`animate.mjs` runs `model.py` once for each frame of each clip, joins the frames into strips, and measures what a still can't show: seams, sliding feet and pixels that blink.

1. Get the still right first, with the steps above. Every frame costs a render, and a clip can't hide a wrong shape. An animal that walks or visits the garden faces -y in the model. That is the lower left, +v on the site, and the way the build walks it.
2. Move the still to `screenshots/3d/<name>-still/`, then copy `examples/fox-clips/` to `screenshots/3d/<name>/`. A copy over the still's folder would replace its `model.py` and `sprite.mjs`, and git keeps no copy of them. The example is the garden's fox with a walk, a sit and an idle. Read its `model.py`, `clips.mjs` and `refs/NOTES.md`, then carry your shape and colours over from the still.
3. Find film of the animal doing each move, and write down the order its parts move in. The fox's sit follows such a note.
4. List the clips in `clips.mjs`: how many frames, how long each shows, and whether it loops. A walk also names its `stride`. The build doesn't pass the frame count or the stride to `model.py`, so keep them the same there. In the fox they are `FRAMES` and `STRIDE` in `walk.py`, and `FRAMES` in `sit.py`.
5. Make `model.py` build the one frame that `--clip` and `--frame` name. Where the shape holds, as in a walk, fuse once and move the skin with `body.pose()`. Where it doesn't, as in a sit, pose the volumes and fuse them again for each frame.
6. Build from the repo's root. The fox's 37 frames take about 40 seconds on six jobs.

	```sh
	node .claude/skills/blender-sprite/scripts/animate.mjs screenshots/3d/<name>
	```

	Add `--clip sit --only 3,4` to render a few frames, and `--pixels` after a change to `sprite.mjs` or `clips.mjs` alone. Each build removes the strips, `clips.json`, `sheet.png` and `sequence.gif` it left in `handoff/`, and writes them again only when every clip has all its frames. A clip that lacks a frame's passes is left out, and the build's last lines name the frames to render.
7. Read what the build prints for each clip, and fix the worst first:
	- A seam is how many pixels change from the last frame of one clip to the first of the next. A join that should be invisible reads 0.
	- A paw that is down should slide 0 px. The build prints this only for a clip without a `stride`. In a walk the ground moves under the paw, so judge its slide in `out/sequence.gif`.
	- No frame should have loose pixels. Keep the least margin at 2 px or more. The fox's sit prints 1, where its tail tip nearly leaves the frame, and that is a known defect.
8. Watch `out/<clip>.gif` and `out/sequence.gif`, which plays the clips in the order of `scene.play` on a patch of lawn. A still sheet can't show a pop or a limp, so judge the motion there.

`references/api.md` lists what `clips.mjs`, `model.py` and `sprite.mjs` may hold for a clip.

## Put it on the site

1. Copy `out/<name>-strip.png` to `art/sprites/<name>-idle.png`. It has no shadow, because `fromStrips` adds one.
2. Give the sprite the `fromStrips(...)` call that the build printed last, and import `fromStrips` from `./strips.mjs`. A sprite that already has a spec keeps its place in `art/pixel/objects.mjs`, `art/pixel/features.mjs` or `art/pixel/scenery.mjs`, so wrap that spec where it is and keep its other clips. The strip holds one frame, so set that spec's `idle` to the printed `{ frames: 1, ms: 1000, loop: true }`. A new object that the garden links goes in `objects` in `art/pixel/objects.mjs`. A new piece of scenery or a visiting animal goes in `extras` in `art/pixel/scenery.mjs`, under its name. Don't add a name to `extras` that another table already holds, because both would write the same picture.
3. Run `node scripts/pixel/build-art.mjs`. `public/art/pixel/<name>-idle.png` or `.webp`, whichever came out smaller, now shows the same picture as `out/<name>-1x.png`.
4. Place the object in the scene, then follow the repo's `AGENTS.md` to check the change.

For clips, copy every `handoff/<name>-<clip>.png` to `art/sprites/` in step 1. These strips carry their own shadows, which move with the animal, so the call that `animate.mjs` prints asks `fromStrips` for none. `art/pixel/fox.mjs` is the worked case. For an animal that visits the garden, follow "To add a species" in `README.md` in place of step 4. It names the clips a visitor needs and ends with the animal's row in `wildlife`. Copy the walk's `stride` from `handoff/clips.json` into that row, because an animal with no `stride` only rests.

## Choose another path

The default is the pipeline that made the garden's fox. It sweeps the volumes, fuses them with a voxel remesh, and casts one ray for each subpixel. Take another path only when its row fits.

| When | Path | Start from |
|---|---|---|
| The body is soft masses that run into each other | `Metaballs`, then `fuse()` | `examples/fox-metaballs/` |
| You have a `.glb` whose licence allows the use | `load_glb()`, with markings by distance along the skin | `examples/fox-glb/` |
| Cloth, stone or metal parts must keep hard edges | `join()` in place of `fuse()` | `examples/statue/` |
| An upright human figure stands on a base | Two cameras, 30° for the base and 15° for the figure | `examples/statue/` |
| The sprite must match the tones of a drawn one | `match` on a material in `sprite.mjs` | `examples/statue/` |
| A face needs a few exact pixels | `landmarks` in `render()` and `detail()` in `sprite.mjs` | `examples/statue/` |
| You want to check the ray caster, or need Cycles | `--passes cycles` on the build command | any example |
| The animal walks, sits or idles | `animate.mjs`, see "Animate it" | `examples/fox-clips/` |

To look for a mesh, run `python3 -I .claude/skills/blender-sprite/scripts/find_mesh.py '<regex>' <out.json>`. It searches Objaverse 1.0 in about four minutes and lists each hit's licence. A CC BY mesh needs a credit on the site. Don't commit a mesh.

To compare versions, run `node .claude/skills/blender-sprite/scripts/compare.mjs <repo> <out.png> <label>=<sprite.png> ...`. To count the pixels in which two PNGs differ inside the first one's frame, run `node .claude/skills/blender-sprite/scripts/diff.mjs <repo> <a.png> <b.png>`.
