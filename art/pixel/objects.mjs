import { Img, softShadow } from './draw.mjs';
import { antikythera } from './antikythera.mjs';
import { book } from './book.mjs';
import { mailbox } from './mailbox.mjs';
import { man } from './man.mjs';
import { door } from './door.mjs';
import { papers } from './papers.mjs';
import { stump } from './stump.mjs';
import { sapling } from './olives.mjs';
import { withSling } from './hammock.mjs';
import { automaton } from './hermes.mjs';
import { radio } from './radio.mjs';
import { toad } from './toad.mjs';

const clip = (n, ms, draw, loop) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });

export const objects = {
  book,
  papers,
  door,
  sapling: {
    w: 56, h: 84, pivot: [27, 74],
    clips: {
      idle: clip(12, 210, (i, n) => sapling(i, n, 'idle'), true),
      drink: clip(6, 180, (i, n) => sapling(i, n, 'drink'), false),
      stretch: clip(6, 180, (i, n) => sapling(i, n, 'stretch'), false),
    },
  },
  radio,
  stump,
  automaton,
  antikythera,
  mailbox,
  // by the fire and at the door he stands beside his pivot, and the warm and gaze strips are drawn there
  man: dressedMan(),
  toad,
};

// The man's poses from art/pixel/man.mjs. The standing, seated and tent clips go in as drawn, the standing one with its
// own shadow. The fire, door and hammock clips repaint the original strips in art/sprites, which carry no shadow: the
// fire and door poses take their ground shadow here, once, and the nap clips are wrapped in the loaded hammock cloth.
function dressedMan() {
  const clips = { ...man.clips };
  for (const pose of ['warm', 'warmSweater', 'gaze', 'gazeSweater']) {
    const raw = man.clips[pose];
    clips[pose] = { ...raw, draw: (i) => softShadow(new Img(man.w, man.h), 79, 106, 15, 5).blit(raw.draw(i), 0, 0) };
  }
  for (const pose of ['nap', 'napSweater']) clips[pose] = withSling(man.clips[pose]);
  return { ...man, clips };
}
