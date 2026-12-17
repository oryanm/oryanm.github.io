# What works at sprite size

These come from four foxes, a tortoise, a statue and a crate built for the garden, and from the fox's walk, sit and idle.

## Shape

- Spend the time on the shape. The foxes share most of their colours, and the better ones have better anatomy.
- Exaggerate the proportions. The statue's head is 1.2 times life size, and its pleats are deeper than real cloth.
- Keep a limb at least 2 px in radius. The imported fox has real proportions, and its forelegs merged into one dark column at 1x.
- Put the far legs past the ends of the near ones, or the body hides them. The tortoise closes its near pair and opens its far pair.
- Swept volumes give you wedges, plates and tapers. Metaballs can't make those, so the metaball fox still needed a swept snout and ears.
- Keep legs and tail in their own `Metaballs()`. In the same group they web into the body.
- Displace the skin along a direction to make fur. The fox uses sine ripples that run with each lock, at about 0.1 units.

## Light and direction

- The light comes from the upper left. The imported fox first faced left, which hid its flank from the light, and the whole body went flat maroon. Mirrored to face right, the flank was lit.
- From 30° an upright human head is a squashed blob. From 15° it has a profile. The second camera has a cost, because the figure then casts no shadow on its base.
- A hard cast shadow breaks a 1x figure into dark blotches. The statue keeps half of it at 1x.

## Colour

- Decide the material for each ray hit, in `mark()`, when an edge matters. Colour by face leaves edges as coarse as the mesh.
- Break a colour edge with a small sine, so that it follows the fur.
- Raise the `weight` of an eye or a nose, or the vote drops it at 1x.
- At 1x, merge the iris into the eyelid and add one bright pixel. The fox does this.
- Give two touching parts different part codes where you want a crease. A crease inside one part leaves specks.
- Use `match` on a surface with many angles. On a box it mottled the faces.

## Size

- The garden shows 1x. 2x is the best balance of shape and pixel look, and 4x starts to look rendered.
- Judge in `garden.png`. A crate that passed on a contact sheet failed beside the other objects.

## Meshes from the web

- Expect a licence with conditions. Objaverse 1.0 has about 2,150 fox entries, and none of its four CC0 ones is a whole fox.
- Markings cost the most time. The mesh had no texture, so every colour edge was a hand-written rule that fits that mesh alone.

## Motion

- Follow film. The fox's sit keeps the order that a filmed fox moves in: forepaws square up, hind feet step in one after the other, haunches drop, tail lands last.
- Give 1x more time than life. The filmed sit takes about 0.7 s, and the fox's takes 0.98 s so that both hind steps show.
- Start a clip on the frame the one before it ends on. The fox's sit begins on the walk's own frame 0, and its idle begins and ends on the seated fox.
- Play a clip backwards for the way back. The sit backwards is the fox getting up. Stop it one frame short, because its first frame is the pose the walk starts on.
- Plant a paw and never move it while it is down. In the sit the near forepaw lands once and the body rolls over it.
- Paint in rest coordinates, so the coat travels with the body. Where a marking sits differently on two poses, blend its two rules, and the edge creeps instead of jumping.
- Set an eye pixel by pixel at 1x, in `detail()`. The vote drew it in a new shape on every frame.
- A lone pixel blinks. `tidy` joins it to its neighbours.
- Hold frames in an idle. The fox's idle renders 7 frames and plays them as 60: mostly still, with a blink, an ear flick and a tail twitch.
- Draw the animal facing one way, and let the site mirror it. The fox then has no turn, and flips at once when its path changes direction.

## Not tried

- An image-to-3D model.
- A turn, or a clip that faces away from the viewer.
