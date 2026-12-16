import type { EnvPredicate, FeatureId, FeatureReaction, GardenObject, ObjectId, Scene } from './definition';
import type { Environment } from './environment';
import { inPolygon, nearestLegal, nudgeOff, TILE, WORLD, type Polygon, type UV } from './space';

// with: beside another object, wherever that object is.
export type Placement =
  | Readonly<{ kind: 'ground'; at: UV }>
  | Readonly<{ kind: 'docked'; feature: FeatureId }>
  | Readonly<{ kind: 'with'; object: ObjectId }>;
export type Layout = Readonly<Record<ObjectId, Placement>>; // always complete

export type Gesture = Readonly<{ kind: 'idle' }> | Readonly<{ kind: 'moving'; object: ObjectId; origin: Placement; preview: UV }>;

export type Snapshot = Readonly<{
  layout: Layout;
  gesture: Gesture;
  persistent: boolean; // false → storage is unavailable and changes won't be saved
}>;

// What a drop did, for the renderer to animate and announce. Effects never change placement.
export type Outcome = Readonly<{
  object: ObjectId;
  placement: Placement;
  clip?: string; // the object's clip, when an interaction rule fired
  feature?: FeatureId;
  host?: ObjectId; // the object it was dropped on, when it stays with it
  featureReaction: FeatureReaction;
  message: string;
}>;

export type Command =
  | Readonly<{ type: 'begin'; object: ObjectId }>
  | Readonly<{ type: 'preview'; at: UV }>
  | Readonly<{ type: 'finish'; at: UV; env: Environment }>
  | Readonly<{ type: 'cancel' }>
  | Readonly<{ type: 'arrange'; object: ObjectId; to: FeatureId | UV | Readonly<{ object: ObjectId }>; env: Environment }>
  | Readonly<{ type: 'reset'; object?: ObjectId }>;

export type Session = Readonly<{
  read(): Snapshot;
  send(command: Command): void;
  dispose(): void;
}>;

// Injected in tests; the browser default is localStorage plus `storage` events.
export type SessionDeps = Readonly<{
  storage: Storage | null;
  subscribe(onKey: (key: string | null) => void): () => void;
}>;

const PREFIX = 'garden:v2:';
const LEGACY_PREFIX = 'garden:v1:'; // v1 stored world pixels { x, y } at the same TILE and origin

const IDLE: Gesture = { kind: 'idle' };

const holds: Record<EnvPredicate, (e: Environment) => boolean> = {
  day: (e) => e.phase === 'day',
  night: (e) => e.phase === 'night',
  wet: (e) => e.wet,
  dry: (e) => !e.wet,
};

// How near a host's foot a guest's foot must land, in tiles.
const MEET_TILES = 1.1;

export type Target = Readonly<{ kind: 'object'; id: ObjectId }> | Readonly<{ kind: 'feature'; id: FeatureId }>;

// What `id` would land on at `at`: the top feature if it has a rule there, else an object it meets, else that feature. So
// a host parked beside a feature never takes the drops meant for it.
export function targetAt(scene: Scene, layout: Layout, id: ObjectId, at: UV): Target | undefined {
  const { interactions, meets } = scene.byId.get(id)!;
  const feature = scene.featureIds.find((f) => inPolygon(at, scene.features[f].polygon));
  if (feature && interactions[feature]) return { kind: 'feature', id: feature };
  for (const host of Object.keys(meets ?? {}) as ObjectId[]) {
    const p = placementAt(scene, layout, host);
    if (Math.hypot(at.u - p.u, at.v - p.v) < MEET_TILES) return { kind: 'object', id: host };
  }
  return feature && { kind: 'feature', id: feature };
}

export function resolveDrop(scene: Scene, layout: Layout, env: Environment, id: ObjectId, origin: Placement, at: UV): { placement: Placement; outcome: Outcome } {
  const obj = scene.byId.get(id)!;
  const target = targetAt(scene, layout, id, at);
  if (target?.kind === 'object') {
    const rule = obj.meets![target.id]!;
    const placement: Placement = { kind: 'with', object: target.id };
    return { placement, outcome: { object: id, placement, clip: rule.clip, host: target.id, featureReaction: 'none', message: rule.say } };
  }
  const feature = target && scene.features[target.id];
  if (!feature) {
    const placement: Placement = { kind: 'ground', at: nearestLegal(scene.ground, at) };
    return { placement, outcome: { object: id, placement, featureReaction: 'none', message: `${obj.label} moved.` } };
  }
  const rule = obj.interactions[feature.id];
  if (rule && (!rule.when || holds[rule.when](env))) {
    const placement: Placement =
      rule.settle === 'dock' ? { kind: 'docked', feature: feature.id }
      : rule.settle === 'return' ? origin
      : { kind: 'ground', at: nudgeOff(scene.ground, feature.polygon, at) };
    const message = rule.say ?? `${obj.label} at the ${feature.label}.`;
    return { placement, outcome: { object: id, placement, clip: rule.clip, feature: feature.id, featureReaction: feature.reaction, message } };
  }
  const placement: Placement = { kind: 'ground', at: nudgeOff(scene.ground, feature.polygon, at) };
  const message = `${obj.label} set down beside the ${feature.label}.`;
  return { placement, outcome: { object: id, placement, feature: feature.id, featureReaction: feature.reaction, message } };
}

// Where a new visitor finds an object, and where a reset sends it.
export function homeOf(o: GardenObject): Exclude<Placement, { kind: 'with' }> {
  return typeof o.home === 'string' ? { kind: 'docked', feature: o.home } : { kind: 'ground', at: o.home };
}

// Where a placement that depends on no other object stands.
export function standsAt(scene: Scene, p: Exclude<Placement, { kind: 'with' }>): UV {
  return p.kind === 'ground' ? p.at : scene.features[p.feature].dock;
}

// Where an object's placement puts it. A guest shares its host's foot.
export function placementAt(scene: Scene, layout: Layout, id: ObjectId): UV {
  const p = layout[id];
  return p.kind === 'with' ? placementAt(scene, layout, p.object) : standsAt(scene, p);
}

// Where to draw an object right now: its drag preview while it moves, else its placement. A guest moves with its host.
export function whereIs(scene: Scene, snapshot: Snapshot, id: ObjectId): UV {
  const g = snapshot.gesture;
  if (g.kind === 'moving' && g.object === id) return g.preview;
  const p = snapshot.layout[id];
  return p.kind === 'with' ? whereIs(scene, snapshot, p.object) : standsAt(scene, p);
}


type StoredTable = Readonly<{
  objects: readonly Readonly<{ id: string; sources: readonly (readonly [key: string, legacy: boolean])[]; docks: Readonly<Record<string, UV>>; hosts: Readonly<Record<string, UV>> }>[];
  walkable: Polygon;
  blocked: readonly Polygon[];
  tile: Readonly<{ w: number; h: number }>;
  origin: Readonly<{ x: number; y: number }>;
}>;

type Stored = Readonly<{ placement: Placement; at: UV; key: string }>;

function storedTable(scene: Scene): StoredTable {
  return {
    objects: scene.objects.map((o) => ({
      id: o.id,
      sources: [
        [PREFIX + o.id, false],
        ...(o.was ?? []).map((w) => [PREFIX + w, false] as const),
        [LEGACY_PREFIX + o.id, true],
        ...(o.was ?? []).map((w) => [LEGACY_PREFIX + w, true] as const),
      ],
      docks: docksOf(scene, o),
      hosts: Object.fromEntries((Object.keys(o.meets ?? {}) as ObjectId[]).map((h) => [h, standsAt(scene, homeOf(scene.byId.get(h)!))])),
    })),
    walkable: scene.ground.walkable,
    blocked: scene.ground.blocked,
    tile: TILE,
    origin: WORLD.origin,
  };
}

function docksOf(scene: Scene, o: GardenObject): Record<string, UV> {
  const docks: Record<string, UV> = {};
  for (const f of scene.featureIds) if (o.interactions[f]?.settle === 'dock') docks[f] = scene.features[f].dock;
  return docks;
}

// The one decoder for stored placements. Never throws: corrupt, unknown or illegal values read as "not stored".
// Self-contained on purpose: prePaintScript inlines it via Function.prototype.toString, so it may only use its arguments.
function readStored(table: StoredTable, storage: Pick<Storage, 'getItem'>, inside: (p: UV, poly: Polygon) => boolean): Record<string, Stored> {
  const out: Record<string, Stored> = {};
  const legal = (p: UV) => inside(p, table.walkable) && !table.blocked.some((b) => inside(p, b));
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  for (const o of table.objects) {
    for (const [key, legacy] of o.sources) {
      let raw: string | null = null;
      try {
        raw = storage.getItem(key);
      } catch {
        return out;
      }
      if (raw === null) continue;
      let d: Record<string, unknown> | null = null;
      try {
        d = JSON.parse(raw);
      } catch {
        // corrupt
      }
      if (d && typeof d === 'object') {
        const at = d.at as Record<string, unknown> | null | undefined;
        if (legacy && finite(d.x) && finite(d.y)) {
          const a = (d.x - table.origin.x) / (table.tile.w / 2);
          const b = (d.y - table.origin.y) / (table.tile.h / 2);
          const p = { u: (a + b) / 2, v: (b - a) / 2 };
          if (legal(p)) out[o.id] = { placement: { kind: 'ground', at: p }, at: p, key };
        } else if (!legacy && d.kind === 'docked' && typeof d.feature === 'string' && o.docks[d.feature]) {
          out[o.id] = { placement: { kind: 'docked', feature: d.feature as FeatureId }, at: o.docks[d.feature]!, key };
        } else if (!legacy && d.kind === 'with' && typeof d.object === 'string' && o.hosts[d.object]) {
          out[o.id] = { placement: { kind: 'with', object: d.object as ObjectId }, at: o.hosts[d.object]!, key };
        } else if (!legacy && d.kind === 'ground' && at && typeof at === 'object' && finite(at.u) && finite(at.v)) {
          const p = { u: at.u, v: at.v };
          if (legal(p)) out[o.id] = { placement: { kind: 'ground', at: p }, at: p, key };
        }
      }
      break; // the first key present decides, valid or not
    }
  }
  // a guest was given its host's home; a host stored elsewhere takes it along
  for (const id in out) {
    const s = out[id]!;
    const host = s.placement.kind === 'with' ? out[s.placement.object] : undefined;
    if (host) out[id] = { placement: s.placement, at: host.at, key: s.key };
  }
  return out;
}

// Saved positions by object id, for code that runs before the session opens.
export function readStoredPositions(scene: Scene, storage: Pick<Storage, 'getItem'>): Partial<Record<ObjectId, UV>> {
  const stored = readStored(storedTable(scene), storage, inPolygon);
  return Object.fromEntries(Object.entries(stored).map(([id, s]) => [id, s.at]));
}

// An inline <script> body that applies saved positions to [data-object] elements before first paint.
// Place it after the garden markup: <script is:inline set:html={prePaintScript(scene)} />
export function prePaintScript(scene: Scene): string {
  return `(function(){try{var s=(${readStored.toString()})(${JSON.stringify(storedTable(scene))},localStorage,${inPolygon.toString()});for(var id in s){var at=s[id].at;document.querySelectorAll('[data-object="'+id+'"]').forEach(function(el){el.style.setProperty('--u',String(at.u));el.style.setProperty('--v',String(at.v));});}}catch(e){}})();`;
}


function browserDeps(): SessionDeps {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    // blocked by the browser
  }
  return {
    storage,
    subscribe(onKey) {
      const listener = (e: StorageEvent) => {
        if (e.storageArea === storage) onKey(e.key);
      };
      window.addEventListener('storage', listener);
      return () => window.removeEventListener('storage', listener);
    },
  };
}

export function openSession(scene: Scene, onChange: (s: Snapshot, o?: Outcome) => void, deps: SessionDeps = browserDeps()): Session {
  const table = storedTable(scene);
  const { storage } = deps;
  const held = new Map<ObjectId, Placement>();

  let persistent = storage !== null && probe(storage);
  let gesture: Gesture = IDLE;
  let layout = loadLayout();

  function loadLayout(): Layout {
    const stored = storage ? readStored(table, storage, inPolygon) : {};
    const next = {} as Record<ObjectId, Placement>;
    for (const o of scene.objects) {
      const s = stored[o.id];
      next[o.id] = s?.placement ?? homeOf(o);
      if (s && s.key !== PREFIX + o.id && persistent) {
        write(o.id, s.placement);
        remove(s.key);
      }
    }
    return next;
  }

  function write(id: ObjectId, p: Placement) {
    if (!storage || !persistent) return;
    const o = scene.byId.get(id)!;
    try {
      if (same(p, homeOf(o))) storage.removeItem(PREFIX + id);
      else storage.setItem(PREFIX + id, JSON.stringify(p));
    } catch {
      persistent = false;
    }
  }

  function remove(key: string) {
    try {
      storage?.removeItem(key);
    } catch {
      persistent = false;
    }
  }

  function snapshot(): Snapshot {
    return { layout, gesture, persistent };
  }

  function commit(id: ObjectId, p: Placement) {
    layout = { ...layout, [id]: p };
    write(id, p);
  }

  function endGesture() {
    gesture = IDLE;
    for (const [id, p] of held) layout = { ...layout, [id]: p };
    held.clear();
  }

  function drop(id: ObjectId, at: UV, env: Environment, origin: Placement) {
    const { placement, outcome } = resolveDrop(scene, layout, env, id, origin, at);
    held.delete(id); // this drop is newer than any remote write held during the gesture
    commit(id, placement);
    endGesture();
    onChange(snapshot(), outcome);
  }

  function send(c: Command) {
    switch (c.type) {
      case 'begin': {
        if (gesture.kind === 'moving' && gesture.object === c.object) return;
        if (gesture.kind === 'moving') endGesture();
        const origin = layout[c.object];
        gesture = { kind: 'moving', object: c.object, origin, preview: placementAt(scene, layout, c.object) };
        break;
      }
      case 'preview':
        if (gesture.kind !== 'moving') return;
        gesture = { ...gesture, preview: c.at };
        break;
      case 'finish':
        if (gesture.kind !== 'moving') return;
        return drop(gesture.object, c.at, c.env, gesture.origin);
      case 'cancel':
        if (gesture.kind !== 'moving') return;
        endGesture();
        break;
      case 'arrange': {
        if (gesture.kind === 'moving') endGesture();
        const at = typeof c.to === 'string' ? scene.features[c.to].dock : 'object' in c.to ? placementAt(scene, layout, c.to.object) : c.to;
        return drop(c.object, at, c.env, layout[c.object]);
      }
      case 'reset': {
        if (gesture.kind === 'moving') endGesture();
        for (const o of scene.objects) if (!c.object || c.object === o.id) commit(o.id, homeOf(o));
        break;
      }
    }
    onChange(snapshot());
  }

  // Merge other tabs' writes at the read boundary. A write to the object being dragged waits for the gesture to end.
  function onStorageKey(key: string | null) {
    if (key !== null && !key.startsWith(PREFIX)) return;
    const stored = storage ? readStored(table, storage, inPolygon) : {};
    let changed = false;
    for (const o of scene.objects) {
      const next = stored[o.id]?.placement ?? homeOf(o);
      if (gesture.kind === 'moving' && gesture.object === o.id) {
        held.set(o.id, next);
      } else if (!same(next, layout[o.id])) {
        layout = { ...layout, [o.id]: next };
        changed = true;
      }
    }
    if (changed) onChange(snapshot());
  }

  const unsubscribe = deps.subscribe(onStorageKey);

  return {
    read: snapshot,
    send,
    dispose: unsubscribe,
  };
}

function probe(storage: Storage): boolean {
  try {
    storage.setItem('garden:probe', '1');
    storage.removeItem('garden:probe');
    return true;
  } catch {
    return false;
  }
}

function same(a: Placement, b: Placement): boolean {
  if (a.kind === 'ground') return b.kind === 'ground' && a.at.u === b.at.u && a.at.v === b.at.v;
  if (a.kind === 'docked') return b.kind === 'docked' && a.feature === b.feature;
  return b.kind === 'with' && a.object === b.object;
}
