# AGENTS.md

This repo is the source of <https://oryanm.github.io>, an Astro site. The home page is the garden, an isometric pixel-art scene whose objects link to the site's other pages and to a few projects elsewhere. `README.md` describes the garden's core and how a renderer draws it.

A merge to `master` deploys the live site.

## Check a change

Run `pnpm check` before you push. It runs the type check, `vitest`, the build and the browser checks in `verify/`. CI runs the same command on every PR.

`pnpm verify` runs the build and the browser checks alone. To drive the garden in a browser, add a test in `verify/` or use `pnpm shot`. Don't write a one-off browser script, and don't start a server or pick a port for a check.

## Look at a change

- `pnpm dev` serves the site and prints its URL. The port is 4321 unless another server holds it. Add `?time=night&weather=snow` to `/` to force a look.
- `pnpm shot --time night --weather snow --size 390x844` builds the site and saves one screenshot of the garden in `screenshots/`. `pnpm shot --help` lists the flags. `--place` puts an object on a feature or a tile.

To show a change to the person who asked for it, send the screenshots or the PR's link. Don't hand them a command to run.

## Rules

A row marked "judgment" has no full check behind it. Where its cell names a partial check, that check catches only what the cell says.

| Rule | Enforced by |
|---|---|
| Import the garden's core only through `src/garden` (its `index.ts`) and `src/garden/projection.css`. | `src/garden/boundary.test.ts`, for relative imports in `.ts`, `.tsx`, `.js`, `.mjs` and `.astro` files under `src` and `integrations` |
| The art set has every sprite and every clip entry the scene needs, each with a `url`. | The `ArtSet` type, and `src/renderers/pixel/art.test.ts`. Neither checks that the picture file exists. |
| The ground is built from pictures no more than 512 px a side, which the page's HTML and CSS place, so it paints with JS off. The lawn covers the camp with no hole down to the wood floor. Every part of the ground is a plain picture: no mask, blend, filter or opacity, and nothing that gives it a layer of its own, so a repaint stays cheap and fractional pixel ratios stay crisp. A `clip-path` that cuts a repeating picture to the lawn's outline is allowed. What a mask or a blend would do is done at build time in `art/pixel/ground.mjs`, which also joins small pieces into bigger ones, because the page pays for each piece on every repaint. | `src/renderers/pixel/ground.test.ts` reads the pictures the manifest names and those in `public/art/pixel/ground/`, and compares them with what the art paints. `verify/ground.spec.ts` looks for holes, once with JS off and at pixel ratios of 1.25 and 3, compares the page at 1920×1080 with the ground's pictures pixel for pixel in clear weather and in snow, and reads the computed style of every part of the ground. Nothing checks where the pictures land at 50% browser zoom. Neither stops a script that moves the ground after load, and nothing caps how many pieces there are. |
| The woods over the ground's box draw each tree, shrub, rock and log as an element of its own, from its sprite's own picture, which the page's HTML and CSS place, so they paint with JS off. No picture joins sprites. | `src/renderers/pixel/woods.test.ts` draws both layers from `woods.generated.ts` and the shipped pictures and compares them with what the art paints, checks that no frame is over 512 px a side, and that no strip's second frame can show beside its first at 50% browser zoom. `verify/woods.spec.ts` compares each layer in the page at 1920×1080, with JS and with JS off, with the art: exact on opaque and clear pixels, within 2 colour steps under a part-transparent one. It also checks that the woods are cut at the box's edge in a window taller than the box, are as sharp after the window grows as on a fresh load, and that the repeating tile of trees is downloaded only in a window that shows past the box. Nothing else checks the woods at that zoom, nothing caps how many elements there are, and nothing stops a build that joins sprites into one picture. |
| Every object in the registry links to a page that the build makes, or to an `http://` or `https://` URL. | `integrations/garden.ts` fails the build |
| A doc or comment names only paths that exist. | `src/docs.test.ts`, for paths under `src`, `scripts`, `art`, `public`, `integrations` and `.github` in tracked Markdown files and in the comments of tracked `.ts`, `.mjs`, `.astro`, `.css` and `.yml` files. It skips `src/content/` and `.generated.ts` files, and a path in `.gitignore` counts as existing. |
| Dragged onto the hammock, the tent at night or either bench, the man docks there and stays after a reload. He draws over each bench he sits on, between the hammock's trees and in front of the bonfire. The stump sorts against the hammock's trees, and the stump or the automaton set in front of a bench draws over him. Other draw order is in the shots row. | The browser checks in `verify/`, which `pnpm check` and `pnpm verify` run |
| In rain the man wears his sweater, except asleep in the tent, and rain that arrives on an open page dresses him. The radio's lamp follows the radio. A click on the radio opens its link. The stage shows uncovered after load. Reduced motion stills the sprites, the lamps and the particles. | The browser checks in `verify/` |
| A window that grows starts no transition or one-shot animation. On a cold load at night, the first frame that shows the stage is the settled scene, with every picture in. | The browser checks in `verify/`. The resize check doesn't count an endless loop that a resize starts. The first-frame check poses its reference on the running endless loops, so a loop that is wrong only in its first cycle passes. |
| The garden is never drawn below scale 1. A window smaller than the garden starts with the bonfire near its middle, and scrolls over the garden both ways. A swipe on open ground scrolls it, every link can be reached, and dragging an object scrolls nothing. What is in the middle of the window stays there when the window changes size, and an object that the keyboard focuses or moves scrolls into it whole, label included. The start, the swipe and the links hold with JS off. | `verify/scroll.spec.ts`, with touch at 390×844 in Chrome. Nothing checks the start in Firefox or Safari. |
| The stage's size and pixel scale live in `src/renderers/pixel/pixel.css`. Fix layout there. Don't measure the page or set `--scale` in JS. The one exception is `src/renderers/pixel/pan.ts`, which measures it to scroll after a resize. | judgment. `verify/resize.spec.ts` fails only when a growing window leaves the scene's width unchanged, or when a resize starts a transition or one-shot animation, adds to the stage, or rewrites the `class` of `<html>` or the `class` or `style` of `.stage`. |
| After a change to anything `/` draws, such as the scene or the stage, run `pnpm shot` with `--time day`, `--time night` and `--weather snow`, each at `--size 1920x1080` and `--size 390x844`. Run the shots one at a time, because each one rebuilds `dist/` and serves from it. Open all six and look for gaps, seams, stray marks and pieces drawn in the wrong order. A defect you can see means the change is not done. | judgment |
| A browser check takes its positions from `scene`. A spot that no feature names goes in `spots` in `verify/garden.ts`. | judgment. `astro check` fails when a name the check reads is gone, and `verify/garden.ts` throws when the `open`, `meadow` or `byFire` spot is no longer open ground. Nothing stops a retyped tile number. |
| A new check asserts what a visitor sees, not how the code makes it. In the PR body, name the past commit or the seeded break that turns it red. | judgment |
| When your diff changes a name, a count or a path, search `README.md`, `design.md`, `AGENTS.md` and the comments for it, and fix what is now false in the same commit. | judgment |
| When the next step can be undone, take it and report what you did. Ask first before anything that cannot be undone, such as a push to `master`. | judgment |
| When a PR moves or renames a file and also changes it, move it in a commit of its own, and say in the PR body that it needs a merge commit, not a squash. A squash folds the move into the edit, and once the edit rewrites about half the file, `git log --follow` stops there. | judgment |
| Merge only after CI is green and the person who asked says to. | judgment. No check is required to merge. |
