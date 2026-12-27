# AGENTS.md

This repo is the source of <https://oryanm.github.io>, an Astro site. The home page is the garden, an isometric pixel-art scene where ten objects link to the site's other pages and to a few projects elsewhere. `README.md` describes the garden's core and how a renderer draws it.

A merge to `master` deploys the live site.

## Check a change

Run `pnpm check` before you push. It runs the type check, `vitest`, the build and the browser checks in `verify/`. CI runs the same command on every PR.

`pnpm verify` runs the build and the browser checks alone. To drive the garden in a browser, add a test in `verify/` or use `pnpm shot`. Don't write a one-off browser script, and don't start a server or pick a port for a check.

## Look at a change

- `pnpm dev` serves the site and prints its URL. The port is 4321 unless another server holds it. Add `?time=night&weather=snow` to `/` to force a look.
- `pnpm shot --time night --weather snow --size 390x844` builds the site and saves one screenshot of the garden in `screenshots/`. `pnpm shot --help` lists the flags. `--place` puts an object on a feature, on a tile or with another object. `--path /guestbook/` shoots the guest book open over the garden, with a few made-up signatures.

To show a change to the person who asked for it, send the screenshots or the PR's link. Don't hand them a command to run.

## Make a sprite from a 3D model

`.claude/skills/blender-sprite/SKILL.md` tells how to sculpt an object or an animal in Blender and turn it into a sprite, or into the strips of a walk, a sit and an idle. The fox's strips are built from `examples/fox-clips/` in that folder. Claude Code loads the file as a skill. Any other agent reads it and follows it.
