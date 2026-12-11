# Midjourney prompt pack

## Setup

- Upload refs **6 (forest diorama)** and **1 (village sheet)** in the web app and use them as style references (`--sref`).
- Keep the same `--sref` URLs and `--sw` on every prompt below. That's what keeps the pieces consistent with each other.
- Save the picks into `art/midjourney/in/` with the file names given below. Upscale first; PNG is best (`magick x.webp x.png` converts).

## 1. Ground textures → `tex-<name>.png`

**Ask for chunky pixel art, never painted textures.** Painted HD textures shrunk ~8× average into mush with no outlines (the first attempts are in `rejected/`). Pixel art drawn big works: the build finds its grid of fake pixels, snaps back to the real ones, reduces them with a filter that keeps one-pixel outlines, and lays them pixel-exact on the ground. The fire-pit ring uses this cobble tile:

```
seamless tile of cobblestone paving, square sandstone setts in rows, 16-bit pixel art, very low resolution, large chunky square pixels clearly visible, each stone with a one pixel dark outline and a light top left edge, limited palette of 6 colours, no anti-aliasing, orthographic top-down, flat even lighting --tile --ar 1:1 --style raw --no plants, bushes, boulders, pebbles, path edge, border, perspective, blur, gradients, text
```

Use the same recipe for the others: swap the first phrase for the material and keep the pixel-art words. The build prints whether it found a grid; if it didn't, the image was painted, not pixel art, and should be redone. `reduce` in `art/pixel/textures.mjs` sets how many source pixels become one.

The prompts below predate that and need the pixel-art words added.

The garden's layout (lawn, paths, plaza, pond bank, forest floor) stays in code. Midjourney only supplies the surface each area is painted with. Each texture is a seamless tile; the build shrinks it to the pixel grid, recolours it onto the site's palette, and lays the lighting and shade on top. **Its colours don't matter, only its shapes and light and dark.**

Grass keeps the garden style reference. The flat textures drop it: at `--sw 300` the diorama refs make Midjourney paint a garden scene (boulders, bushes, a path running through) instead of one surface.

Grass tail:

```
detailed HD pixel art, flat even lighting, no vignette --tile --ar 1:1 --sref <ref6> <ref1> --sw 300 --style raw --no objects, horizon, border, text
```

Flat tail:

```
one single material filling the entire frame edge to edge, uniform density, orthographic top-down, flat even lighting, no vignette, game texture --tile --ar 1:1 --style raw --no plants, bushes, shrubs, flowers, boulders, rocks, pebbles, path, edge, border, perspective, horizon, objects, text
```

| File | Covers | Prompt (then its tail) |
|---|---|---|
| `tex-grass.png` | the lawn and the meadow, tiled across the screen at 256 px | `seamless texture of short lush lawn grass seen from a high three-quarter isometric game camera, small tufts and individual blades, light from the top left,` |
| `tex-cobble.png` | the ring round the fire pit, 1.5 tiles across | `cobblestone paving, small rounded river stones packed tight, light from the left,` |
| `tex-dirt.png` | the bare ground under the tree house, 2 tiles across | `bare packed brown earth with scattered dry leaves, light from the left,` |
| `tex-sand.png` | the pond bank and the fire pit floor, 2 tiles across | `fine pale sand, light from the left,` |
| `tex-forestFloor.png` | the floor of the wood outside the walls, 3 tiles across | `dark forest floor of leaf litter and pine needles, light from the left,` |

Still getting a scene? A mixed image still works if a clean band of the material runs through it: cut a strip of it, cross-fade its edges so it wraps, and use that. Textures don't need to be square.

- Grass is the only one drawn at the game's angle, so its blades stand up. Everything else lies flat, so it's drawn top-down and laid onto the grid.
- **Even lighting matters most.** The build stretches each texture's light and dark across a palette ramp, so a vignette or a big soft shadow turns into a blotch that repeats. Pick tiles where the light and dark are small and evenly spread.
- Keep moss and leaves a clearly different hue from the stone or soil. That's how the build tells them apart and gives them the green or leaf ramp.
- Add variants as `tex-grass-2.png`, `tex-grass-3.png`, … They take turns in broad patches, which hides the repeat. Two grasses are worth it; one of the rest is usually enough.
- Any texture you skip keeps its current hand-painted look, so you can add them one at a time.

Then run `node scripts/pixel/build-art.mjs`. It lists the textures it used and writes `art/midjourney/in/preview.png`, which shows each one recoloured and tiled 2×2 so you can spot seams. Set `GARDEN_TEXTURES=<dir>` to try a folder of candidates without touching `in/`.

## 2. Objects sheet → `objects.png`

```
game asset sheet of nine separate isometric props, same scale, evenly spaced in a 3 by 3 grid with empty space around each, each standing on its own with a small soft contact shadow: a wooden crate overflowing with papers and scrolls, a standalone arched wooden door in a stone frame, a small young tree with dark purple leaves in a terracotta pot, a vintage soviet era transistor radio, a hollow old tree stump with a dark hole, a bronze Greek automaton robot with a winged helmet, a bronze Antikythera mechanism of gears on a small stone pedestal, an open old leather book on a small wooden lectern, a standing man in casual clothes, detailed HD pixel art, 2:1 isometric game art, light from top left, plain flat light grey background --ar 1:1 --sref <ref6> <ref1> --sw 300 --style raw --no text, labels, numbers, grid lines
```

If one or two props come out wrong, use **Vary Region** on just those, or generate them alone with the same prompt cut down to that prop. Name single props `obj-<name>.png`: papers, door, sapling, radio, stump, automaton, antikythera, book or man.

## 3. The man's poses → `man-<pose>.png`

Use the chosen man as an **omni / character reference** (`--oref <man image> --ow 100`) so it's the same person. Generate one pose per image:

- `man-nap.png`: lying asleep in a hammock (show the hammock)
- `man-sunbathe.png`: lying on a wooden lounge chair (show the chair)
- `man-sit.png`: sitting on a wooden chair (show the chair)
- `man-wave.png`: standing and waving

Use this prompt, filling in the pose:

```
<pose>, isometric game sprite, detailed HD pixel art, light from top left, plain flat light grey background --ar 1:1 --oref <man> --ow 100 --sref <ref6> <ref1> --sw 300 --style raw
```
