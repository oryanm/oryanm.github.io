import type { Weather } from './environment';
import { isLegal, inPolygon, type Ground, type UV } from './space';
import { features, world, type FeatureId, type FeatureReaction, type FeatureSprite, type Light, type World } from './world';

export type { FeatureId, FeatureReaction, FeatureSprite, Light, World };

export type EnvPredicate = 'day' | 'night' | 'wet' | 'dry';

// dock: the object stays on the feature. return: it goes back where it was picked up. nudge: it lands beside the feature.
export type Settle = 'dock' | 'return' | 'nudge';

export type Interaction = Readonly<{ clip: string; settle: Settle; when?: EnvPredicate; say?: string }>;

// Dropped on another object, the host, an object stays with it and goes where it goes. The guest shows `clip` there, and
// the host shows `hostClip` for as long as it has company.
export type Meeting = Readonly<{ clip: string; hostClip: string; say: string }>;

// Clothes for the weather: in one of `weather`, the object shows each clip's `<clip><suffix>` picture instead, except
// the clips in `plain`, which have none. Only the picture changes; sorting, lamps and rules go by the clip's own name.
export type Outfit = Readonly<{ suffix: string; weather: readonly Weather[]; plain?: readonly string[] }>;

// A page the build makes, or a page on another site.
type Href = `/${string}/` | `https://${string}`;

type LanHref = `http://${string}`;

type ObjectSpec = Readonly<{
  id: string;
  label: string;
  sprite: string;
  href: Href | null;
  lanHref?: LanHref;
  home: UV | FeatureId; // where a new visitor finds it: a spot on the ground, or a feature it docks on
  interactions: Readonly<Partial<Record<FeatureId, Interaction>>>;
  meets?: Readonly<Record<string, Meeting>>; // by the host's id
  outfit?: Outfit;
  was?: readonly string[]; // former ids; a rename keeps visitors' saved positions
}>;

// THE registry. Adding an object or an interaction is one edit here.
const objects = [
  {
    id: 'blogs',
    label: 'Blog',
    sprite: 'papers',
    href: '/blog/',
    home: { u: 14.25, v: 5 },
    was: ['blog'],
    interactions: {
      bonfire: { clip: 'singe', settle: 'return', when: 'dry', say: 'The pages curl at the edges. Back they go.' },
    },
  },
  {
    id: 'links',
    label: 'Links',
    sprite: 'door',
    href: '/links/',
    home: { u: 5.25, v: 0.94 },
    interactions: {
      treeHouse: { clip: 'open', settle: 'dock', say: 'The door fits the tree house.' },
    },
  },
  {
    id: 'darcula-forest',
    label: 'Darcula Forest',
    sprite: 'sapling',
    href: '/darcula-forest/',
    home: { u: 7.58, v: 3.73 },
    interactions: {
      pond: { clip: 'drink', settle: 'nudge', say: 'The little tree takes a long drink.' },
      treeHouse: { clip: 'stretch', settle: 'nudge', say: 'It stretches up toward the big tree.' },
    },
  },
  {
    id: 'stalker',
    label: 'Stalker',
    sprite: 'radio',
    href: 'https://github.com/oryanm/stalker',
    lanHref: 'http://192.168.0.109:8080/',
    home: 'bonfire',
    interactions: {
      pond: { clip: 'fizz', settle: 'return', say: 'Kssht. The radio fizzes and is fished back out.' },
      bonfire: { clip: 'tune', settle: 'dock', when: 'night', say: 'Static, then a far-off song by the fire.' },
    },
  },
  {
    id: 'pihole',
    label: 'Pi-hole',
    sprite: 'stump',
    href: 'https://pi-hole.net/',
    lanHref: 'http://192.168.0.109/admin/',
    home: { u: 3.72, v: 20.16 },
    interactions: {
      bonfire: { clip: 'smoulder', settle: 'return', when: 'dry', say: 'The stump smoulders. Not firewood today.' },
      pond: { clip: 'float', settle: 'return', say: 'The stump bobs, then drifts back to shore.' },
    },
  },
  {
    id: 'hermes',
    label: 'Hermes',
    sprite: 'automaton',
    href: '/hermes/',
    home: 'bonfire',
    interactions: {
      pond: { clip: 'refuse', settle: 'return', say: 'Hermes will not wade. Bronze has standards.' },
      bonfire: { clip: 'warm', settle: 'dock', say: 'Hermes warms its gears by the fire.' },
    },
  },
  {
    id: 'gql-tools',
    label: 'GraphQL tools',
    sprite: 'antikythera',
    href: 'https://github.com/graphql-java-kickstart/graphql-java-tools',
    home: { u: 14.14, v: 4.23 },
    was: ['prism'],
    interactions: {
      pond: { clip: 'sink', settle: 'return', say: 'Two thousand years underwater was enough.' },
    },
  },
  {
    id: 'virtues',
    label: 'Virtues',
    sprite: 'book',
    href: '/virtues/',
    home: { u: 14.84, v: 4.78 },
    interactions: {
      pond: { clip: 'flinch', settle: 'return', say: 'The book will not go near the water.' },
    },
  },
  {
    id: 'guestbook',
    label: 'Guest book',
    sprite: 'mailbox',
    href: '/guestbook/',
    home: { u: 18.41, v: 1.59 },
    interactions: {
      pond: { clip: 'refuse', settle: 'return', say: 'The mailbox keeps its letters dry.' },
    },
  },
  {
    id: 'about',
    label: 'About me',
    sprite: 'man',
    href: '/about/',
    home: 'hammock',
    was: ['me'],
    interactions: {
      hammock: { clip: 'nap', settle: 'dock', say: 'A nap in the hammock.' },
      bonfire: { clip: 'warm', settle: 'dock', say: 'Warming up by the fire.' },
      tent: { clip: 'sleep', settle: 'dock', say: 'Out like a light, boots and all.' },
      benchLeft: { clip: 'sit', settle: 'dock', say: 'Taking a seat by the fire.' },
      benchRight: { clip: 'sit', settle: 'dock', say: 'Taking a seat by the fire.' },
    },
    meets: {
      links: { clip: 'gaze', hostClip: 'open', say: 'A look at what lies beyond.' },
    },
    // A green sweater when the weather turns, his t-shirt otherwise. In the tent only his boots show.
    outfit: { suffix: 'Sweater', weather: ['rain', 'storm', 'snow', 'fog'], plain: ['sleep'] },
  },
  {
    id: 'frog',
    label: 'Frog',
    sprite: 'toad',
    href: null,
    home: { u: 8.125, v: 17 },
    interactions: {
      pond: { clip: 'swim', settle: 'dock', say: 'The frog settles into the pond.' },
    },
  },
] as const satisfies readonly ObjectSpec[];

export type ObjectId = (typeof objects)[number]['id'];
export type ObjectSprite = (typeof objects)[number]['sprite'];

export type GardenObject = Readonly<{
  id: ObjectId;
  label: string;
  sprite: ObjectSprite;
  href: Href | null;
  lanHref?: LanHref;
  home: UV | FeatureId;
  interactions: Readonly<Partial<Record<FeatureId, Interaction>>>;
  meets?: Readonly<Partial<Record<ObjectId, Meeting>>>;
  outfit?: Outfit;
  was?: readonly string[];
}>;

// The picture an object shows for `clip` in `weather`: its outfit's, when the weather calls for one.
export function pictureOf(o: GardenObject, clip: string, weather: Weather | undefined): string {
  const w = o.outfit;
  return w && weather && w.weather.includes(weather) && !w.plain?.includes(clip) ? clip + w.suffix : clip;
}

export type Feature = Readonly<{
  id: FeatureId;
  label: string;
  polygon: readonly UV[];
  dock: UV;
  priority: number;
  reaction: FeatureReaction;
  lights: readonly Light[];
  sprite: FeatureSprite;
  axis?: 'u' | 'v';
}>;

export type Scene = Readonly<{
  world: World;
  ground: Ground;
  objects: readonly GardenObject[];
  features: Readonly<Record<FeatureId, Feature>>;
  featureIds: readonly FeatureId[]; // highest priority first
  byId: ReadonlyMap<ObjectId, GardenObject>;
  aliases: ReadonlyMap<string, ObjectId>; // former id → current id
}>;

// In tiles. The papers, the book and the mechanism stand close together among the camp's supplies.
const MIN_HOME_GAP = 0.6;

// Builds the scene and throws one error listing every problem, so a bad registry fails the build and the tests.
export function compileScene(objs: readonly GardenObject[]): Scene {
  const problems: string[] = [];
  const featureList = (Object.keys(features) as FeatureId[]).map((id): Feature => {
    const f = features[id];
    return { id, ...f, sprite: ('sprite' in f ? f.sprite : id) as FeatureSprite };
  });
  const ground: Ground = { walkable: world.courtyard, blocked: featureList.map((f) => f.polygon) };

  for (const f of featureList) {
    if (!inPolygon(f.dock, f.polygon)) problems.push(`feature ${f.id}: dock is outside its polygon`);
    if (!f.polygon.every((p) => inPolygon(p, world.courtyard))) problems.push(`feature ${f.id}: polygon leaves the courtyard`);
  }

  const byId = new Map<ObjectId, GardenObject>();
  const aliases = new Map<string, ObjectId>();
  const hrefs = new Set<string>();
  for (const o of objs) {
    if (byId.has(o.id)) problems.push(`object ${o.id}: duplicate id`);
    byId.set(o.id, o);
    if (o.href !== null) {
      if (hrefs.has(o.href)) problems.push(`object ${o.id}: duplicate href ${o.href}`);
      hrefs.add(o.href);
    }
    if (typeof o.home === 'string') {
      // a saved docked placement reads back only where the object has a docking rule, so a home must have one too
      if (o.interactions[o.home]?.settle !== 'dock') problems.push(`object ${o.id}: home is a feature it does not dock on`);
    } else if (!isLegal(ground, o.home)) problems.push(`object ${o.id}: home is not on legal ground`);
    for (const [fid, rule] of Object.entries(o.interactions)) {
      if (!(fid in features)) problems.push(`object ${o.id}: interaction names unknown feature ${fid}`);
      if (rule?.clip === 'idle') problems.push(`object ${o.id}: interaction clip cannot be idle`);
    }
  }
  for (const o of objs) {
    for (const [host, rule] of Object.entries(o.meets ?? {})) {
      const h = byId.get(host as ObjectId);
      if (!h) problems.push(`object ${o.id}: meets unknown object ${host}`);
      // a host stands on the ground or on a feature, so where a guest is never depends on a chain of objects
      else if (h.meets) problems.push(`object ${o.id}: meets ${host}, which meets others itself`);
      if (rule?.clip === 'idle' || rule?.hostClip === 'idle') problems.push(`object ${o.id}: meeting clip cannot be idle`);
    }
    for (const alias of o.was ?? []) {
      if (byId.has(alias as ObjectId) || aliases.has(alias)) problems.push(`object ${o.id}: alias ${alias} is already taken`);
      aliases.set(alias, o.id);
    }
  }
  const homeAt = (o: GardenObject): UV => (typeof o.home === 'string' ? features[o.home].dock : o.home);
  objs.forEach((a, i) =>
    objs.slice(i + 1).forEach((b) => {
      // Objects that share a dock hold poses that draw clear of each other.
      if (typeof a.home === 'string' && a.home === b.home) return;
      const [p, q] = [homeAt(a), homeAt(b)];
      if (Math.hypot(p.u - q.u, p.v - q.v) < MIN_HOME_GAP) problems.push(`objects ${a.id} and ${b.id}: homes overlap`);
    }),
  );

  if (problems.length > 0) throw new Error(`Invalid garden registry:\n- ${problems.join('\n- ')}`);

  return {
    world,
    ground,
    objects: objs,
    features: Object.fromEntries(featureList.map((f) => [f.id, f])) as Record<FeatureId, Feature>,
    featureIds: [...featureList].sort((a, b) => b.priority - a.priority).map((f) => f.id),
    byId,
    aliases,
  };
}

export const scene: Scene = compileScene(objects);

// Shared by the garden sprite and the destination page's ObjectBadge or Hero, so the browser morphs one into the other.
export function transitionName(id: ObjectId): string {
  return `obj-${id}`;
}
