import { describe, expect, it } from 'vitest';
import { scene, type ObjectId } from './definition';
import { deriveEnvironment, type Environment, type Override } from './environment';
import { homeOf, openSession, prePaintScript, readStoredPositions, resolveDrop, standsAt, whereIs, type Layout, type Outcome, type Placement, type SessionDeps, type Snapshot } from './session';
import { inPolygon, isLegal, toScreen, type UV } from './space';

const place = { label: 'Test', lat: 0, lon: 0, timeZone: 'UTC' };
const env = (o: Override) => deriveEnvironment(undefined, place, 0, o);
const day = env({ time: 'day', weather: 'clear' });
const night = env({ time: 'night', weather: 'clear' });
const rain = env({ time: 'day', weather: 'rain' });

const home = (id: ObjectId): Placement => homeOf(scene.byId.get(id)!);
const homes = Object.fromEntries(scene.objects.map((o) => [o.id, homeOf(o)])) as Layout;
const drop = (e: Environment, id: ObjectId, origin: Placement, at: UV, layout = homes) => resolveDrop(scene, layout, e, id, origin, at);
const insideOf = (f: keyof typeof scene.features) => scene.features[f].dock;

// localStorage shared by "tabs": a write in one tab fires `storage` in every other tab, like the browser.
function storageHub(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const listeners = new Set<{ owner: object; fn: (key: string | null) => void }>();
  const tab = (): SessionDeps => {
    const owner = {};
    const notify = (key: string | null) => listeners.forEach((l) => l.owner !== owner && l.fn(key));
    const storage: Storage = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => {
        data.set(k, String(v));
        notify(k);
      },
      removeItem: (k) => {
        data.delete(k);
        notify(k);
      },
      clear: () => {
        data.clear();
        notify(null);
      },
      key: (i) => [...data.keys()][i] ?? null,
      get length() {
        return data.size;
      },
    };
    return {
      storage,
      subscribe(fn) {
        const l = { owner, fn };
        listeners.add(l);
        return () => listeners.delete(l);
      },
    };
  };
  return { data, tab };
}

function open(deps: SessionDeps) {
  const changes: { snapshot: Snapshot; outcome?: Outcome }[] = [];
  const session = openSession(scene, (snapshot, outcome) => changes.push({ snapshot, outcome }), deps);
  return { session, changes, layout: () => session.read().layout };
}

describe('resolveDrop', () => {
  it('open ground: the object stays where it was dropped', () => {
    const at = { u: 6, v: 3 };
    const { placement, outcome } = drop(day, 'virtues', home('virtues'), at);
    expect(placement).toEqual({ kind: 'ground', at });
    expect(outcome).toMatchObject({ object: 'virtues', featureReaction: 'none' });
    expect(outcome.clip).toBeUndefined();
  });

  it('outside the walls: the object lands on the nearest legal ground', () => {
    const { placement } = drop(day, 'virtues', home('virtues'), { u: -2, v: 6 });
    expect(placement.kind).toBe('ground');
    if (placement.kind === 'ground') expect(isLegal(scene.ground, placement.at)).toBe(true);
  });

  it.each(['benchLeft', 'benchRight'] as const)('only the man sits: the book dropped on %s lands on legal ground beside it', (bench) => {
    const at = insideOf(bench);
    expect(isLegal(scene.ground, at)).toBe(false);
    const { placement, outcome } = drop(day, 'virtues', home('virtues'), at);
    expect(outcome).toMatchObject({ feature: bench, featureReaction: 'none', message: 'Virtues set down beside the ' + scene.features[bench].label + '.' });
    expect(outcome.clip).toBeUndefined();
    expect(placement.kind).toBe('ground');
    if (placement.kind === 'ground') {
      expect(isLegal(scene.ground, placement.at)).toBe(true);
      expect(Math.hypot(placement.at.u - at.u, placement.at.v - at.v)).toBeLessThan(1);
    }
  });


  it.each(['benchLeft', 'benchRight'] as const)('the man sits on %s by day and by night', (bench) => {
    for (const e of [day, night]) {
      const { placement, outcome } = drop(e, 'about', home('about'), insideOf(bench));
      expect(placement).toEqual({ kind: 'docked', feature: bench });
      expect(outcome).toMatchObject({ clip: 'sit', feature: bench, featureReaction: 'none', message: 'Taking a seat by the fire.' });
    }
  });

  it('rule with settle dock: the man in the hammock docks and both animate', () => {
    const { placement, outcome } = drop(day, 'about', home('about'), insideOf('hammock'));
    expect(placement).toEqual({ kind: 'docked', feature: 'hammock' });
    expect(outcome).toMatchObject({ clip: 'nap', feature: 'hammock', featureReaction: 'sway', message: 'A nap in the hammock.' });
  });

  it('the book has no rule on the hammock: the hammock sways and the book lands beside it', () => {
    const { placement, outcome } = drop(day, 'virtues', home('virtues'), insideOf('hammock'));
    expect(outcome).toMatchObject({ feature: 'hammock', featureReaction: 'sway' });
    expect(outcome.clip).toBeUndefined();
    expect(placement.kind).toBe('ground');
    if (placement.kind === 'ground') expect(isLegal(scene.ground, placement.at)).toBe(true);
  });

  it('rule with settle return: radio in the pond fizzes and goes back to where it was picked up', () => {
    const origin: Placement = { kind: 'ground', at: { u: 6, v: 4 } };
    const { placement, outcome } = drop(day, 'stalker', origin, insideOf('pond'));
    expect(placement).toEqual(origin);
    expect(outcome).toMatchObject({ clip: 'fizz', featureReaction: 'ripple' });
  });

  it('rule with settle nudge: the sapling drinks and stays beside the pond', () => {
    const { placement, outcome } = drop(day, 'darcula-forest', home('darcula-forest'), insideOf('pond'));
    expect(outcome.clip).toBe('drink');
    expect(placement.kind).toBe('ground');
    if (placement.kind === 'ground') {
      expect(isLegal(scene.ground, placement.at)).toBe(true);
      const pond = scene.features.pond.dock;
      expect(Math.hypot(placement.at.u - pond.u, placement.at.v - pond.v)).toBeLessThan(2.5);
    }
  });

  it('`when` gates the rule: the radio tunes in at the fire at night; by day the fire only flares and it lands beside it', () => {
    expect(drop(night, 'stalker', home('stalker'), insideOf('bonfire')).placement).toEqual({ kind: 'docked', feature: 'bonfire' });
    const { placement, outcome } = drop(day, 'stalker', home('stalker'), insideOf('bonfire'));
    expect(outcome).toMatchObject({ feature: 'bonfire', featureReaction: 'flare' });
    expect(outcome.clip).toBeUndefined();
    expect(placement.kind === 'ground' && !inPolygon(placement.at, scene.features.bonfire.polygon)).toBe(true);
  });

  it.each(['about', 'hermes'] as const)('%s warms at the fire by day and by night', (id) => {
    for (const e of [day, night]) {
      const { placement, outcome } = drop(e, id, home(id), insideOf('bonfire'));
      expect(placement).toEqual({ kind: 'docked', feature: 'bonfire' });
      expect(outcome).toMatchObject({ clip: 'warm', feature: 'bonfire', featureReaction: 'flare' });
    }
  });

  it('the man turns in at the tent by day and by night', () => {
    for (const e of [day, night]) {
      const { placement, outcome } = drop(e, 'about', home('about'), insideOf('tent'));
      expect(placement).toEqual({ kind: 'docked', feature: 'tent' });
      expect(outcome).toMatchObject({ clip: 'sleep', feature: 'tent', featureReaction: 'sway', message: 'Out like a light, boots and all.' });
    }
  });

  it('`dry` gates the singe: papers on the bonfire singe when dry, not in the rain', () => {
    expect(drop(day, 'blogs', home('blogs'), insideOf('bonfire')).outcome.clip).toBe('singe');
    expect(drop(rain, 'blogs', home('blogs'), insideOf('bonfire')).outcome.clip).toBeUndefined();
  });

  it('no rule on a feature: the feature reacts and the object is nudged just off its edge', () => {
    const well = scene.features.well.dock;
    const at = { u: well.u + 0.5, v: well.v + 0.2 };
    const { placement, outcome } = drop(day, 'virtues', home('virtues'), at);
    expect(outcome).toMatchObject({ feature: 'well', featureReaction: 'draw' });
    expect(placement.kind).toBe('ground');
    if (placement.kind === 'ground') {
      expect(isLegal(scene.ground, placement.at)).toBe(true);
      expect(Math.hypot(placement.at.u - at.u, placement.at.v - at.v)).toBeLessThan(1.5);
    }
  });

  it('is deterministic: the same drop resolves to the same placement', () => {
    const a = drop(day, 'hermes', home('hermes'), { u: scene.features.well.dock.u + 0.2, v: scene.features.well.dock.v - 0.4 });
    const b = drop(day, 'hermes', home('hermes'), { u: scene.features.well.dock.u + 0.2, v: scene.features.well.dock.v - 0.4 });
    expect(a).toEqual(b);
  });
});

describe('the man at the door', () => {
  const doorHome = standsAt(scene, homeOf(scene.byId.get('links')!));
  const withDoor: Placement = { kind: 'with', object: 'links' };
  const moved: UV = { u: 9, v: 19 };

  it('dropped on the door, he stays with it', () => {
    const { placement, outcome } = drop(day, 'about', home('about'), doorHome);
    expect(placement).toEqual(withDoor);
    expect(outcome).toMatchObject({ clip: 'gaze', host: 'links', featureReaction: 'none' });
  });

  it('the door takes drops where it stands now, not where it started', () => {
    const layout: Layout = { ...homes, links: { kind: 'ground', at: moved } };
    expect(drop(day, 'about', home('about'), moved, layout).placement).toEqual(withDoor);
    expect(drop(day, 'about', home('about'), doorHome, layout).placement).toEqual({ kind: 'ground', at: doorHome });
  });

  it('a door parked beside the bench leaves the bench its drops and its key', () => {
    const { dock } = scene.features.benchLeft;
    const beside = { u: dock.u - 0.4, v: dock.v };
    expect(isLegal(scene.ground, beside)).toBe(true);
    const layout: Layout = { ...homes, links: { kind: 'ground', at: beside } };
    expect(drop(day, 'about', home('about'), dock, layout).placement).toEqual({ kind: 'docked', feature: 'benchLeft' });
    expect(drop(day, 'about', home('about'), beside, layout).placement).toEqual(withDoor);
    const { session, layout: now } = open(storageHub().tab());
    session.send({ type: 'arrange', object: 'links', to: beside, env: day });
    session.send({ type: 'arrange', object: 'about', to: 'benchLeft', env: day });
    expect(now().about).toEqual({ kind: 'docked', feature: 'benchLeft' });
  });

  it('only the man meets the door: the book dropped on it stands where it was dropped', () => {
    expect(drop(day, 'virtues', home('virtues'), doorHome).placement).toEqual({ kind: 'ground', at: doorHome });
  });

  it('he goes where the door goes: while it is dragged, once it lands, and onto the tree house', () => {
    const { session } = open(storageHub().tab());
    const him = () => whereIs(scene, session.read(), 'about');
    session.send({ type: 'arrange', object: 'about', to: { object: 'links' }, env: day });
    expect(him()).toEqual(doorHome);
    session.send({ type: 'begin', object: 'links' });
    session.send({ type: 'preview', at: moved });
    expect(him()).toEqual(moved);
    session.send({ type: 'cancel' });
    expect(him()).toEqual(doorHome);
    session.send({ type: 'arrange', object: 'links', to: 'treeHouse', env: day });
    expect(him()).toEqual(scene.features.treeHouse.dock);
  });

  it('picked up from the door and put back, he is with it again; dropped elsewhere, he is not', () => {
    const { session, layout } = open(storageHub().tab());
    session.send({ type: 'arrange', object: 'about', to: { object: 'links' }, env: day });
    session.send({ type: 'begin', object: 'about' });
    session.send({ type: 'preview', at: moved });
    session.send({ type: 'cancel' });
    expect(layout().about).toEqual(withDoor);
    session.send({ type: 'arrange', object: 'about', to: moved, env: day });
    expect(layout().about).toEqual({ kind: 'ground', at: moved });
  });

  it('is stored, and is drawn at the door wherever the door is stored', () => {
    const hub = storageHub();
    const { session } = open(hub.tab());
    session.send({ type: 'arrange', object: 'about', to: { object: 'links' }, env: day });
    expect(open(hub.tab()).layout().about).toEqual(withDoor);
    expect(readStoredPositions(scene, hub.tab().storage!)).toEqual({ about: doorHome });
    session.send({ type: 'arrange', object: 'links', to: moved, env: day });
    expect(readStoredPositions(scene, hub.tab().storage!)).toEqual({ about: moved, links: moved });
  });
});

describe('session commands', () => {
  it('starts with every object at home and nothing stored', () => {
    const hub = storageHub();
    const { session, layout } = open(hub.tab());
    for (const o of scene.objects) expect(layout()[o.id]).toEqual(home(o.id));
    expect(session.read()).toMatchObject({ gesture: { kind: 'idle' }, persistent: true });
    expect([...hub.data.keys()]).toEqual([]);
  });

  it('begin → preview → finish moves the object, persists it and reports the outcome', () => {
    const hub = storageHub();
    const { session, changes, layout } = open(hub.tab());
    session.send({ type: 'begin', object: 'about' });
    session.send({ type: 'preview', at: { u: 9, v: 2 } });
    expect(whereIs(scene, session.read(), 'about')).toEqual({ u: 9, v: 2 });
    expect(layout().about).toEqual(home('about'));
    session.send({ type: 'finish', at: insideOf('hammock'), env: day });
    expect(layout().about).toEqual({ kind: 'docked', feature: 'hammock' });
    expect(whereIs(scene, session.read(), 'about')).toEqual(scene.features.hammock.dock);
    expect(JSON.parse(hub.data.get('garden:v2:about')!)).toEqual({ kind: 'docked', feature: 'hammock' });
    expect(changes.at(-1)!.outcome).toMatchObject({ object: 'about', clip: 'nap' });
  });

  it('cancel leaves the layout and storage untouched', () => {
    const hub = storageHub();
    const { session, layout } = open(hub.tab());
    session.send({ type: 'begin', object: 'hermes' });
    session.send({ type: 'preview', at: { u: 2, v: 6 } });
    session.send({ type: 'cancel' });
    expect(layout().hermes).toEqual(home('hermes'));
    expect(session.read().gesture).toEqual({ kind: 'idle' });
    expect(hub.data.size).toBe(0);
  });

  it('arrange to a feature resolves like a drop on it', () => {
    const hub = storageHub();
    const { session, changes, layout } = open(hub.tab());
    session.send({ type: 'arrange', object: 'links', to: 'treeHouse', env: day });
    expect(layout().links).toEqual({ kind: 'docked', feature: 'treeHouse' });
    expect(changes.at(-1)!.outcome?.clip).toBe('open');
  });

  it('reset sends everything home and clears storage', () => {
    const hub = storageHub();
    const { session, layout } = open(hub.tab());
    session.send({ type: 'arrange', object: 'links', to: 'treeHouse', env: day });
    session.send({ type: 'arrange', object: 'hermes', to: { u: 6, v: 3 }, env: day });
    session.send({ type: 'reset', object: 'hermes' });
    expect(layout().hermes).toEqual(home('hermes'));
    expect(layout().links.kind).toBe('docked');
    session.send({ type: 'reset' });
    expect(layout().links).toEqual(home('links'));
    expect(hub.data.size).toBe(0);
  });

  it('commands outside a gesture are ignored', () => {
    const hub = storageHub();
    const { session, changes } = open(hub.tab());
    session.send({ type: 'preview', at: { u: 1, v: 1 } });
    session.send({ type: 'finish', at: { u: 1, v: 1 }, env: day });
    session.send({ type: 'cancel' });
    expect(changes).toEqual([]);
  });

  it('keeps working in memory when storage is unavailable', () => {
    const throwing = storageHub().tab();
    const broken: Storage = {
      ...throwing.storage!,
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const { session, layout } = open({ ...throwing, storage: broken });
    expect(session.read().persistent).toBe(false);
    session.send({ type: 'arrange', object: 'hermes', to: { u: 6, v: 3 }, env: day });
    expect(layout().hermes).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
  });
});

describe('decoding stored placements', () => {
  const read = (data: Record<string, string>) => open(storageHub(data).tab()).layout();

  it('restores valid ground and docked placements', () => {
    const layout = read({
      'garden:v2:hermes': JSON.stringify({ kind: 'ground', at: { u: 6, v: 3 } }),
      'garden:v2:about': JSON.stringify({ kind: 'docked', feature: 'hammock' }),
    });
    expect(layout.hermes).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
    expect(layout.about).toEqual({ kind: 'docked', feature: 'hammock' });
  });

  // The book read in the hammock until it lost that rule; a returning visitor may still have it stored there.
  it('sends the book home from the hammock, where it no longer docks', () => {
    const stored = { 'garden:v2:virtues': JSON.stringify({ kind: 'docked', feature: 'hammock' }) };
    expect(read(stored).virtues).toEqual(home('virtues'));
    expect(readStoredPositions(scene, storageHub(stored).tab().storage!)).toEqual({});
  });

  it.each([
    ['corrupt JSON', '{not json'],
    ['a non-object', '42'],
    ['null', 'null'],
    ['a missing coordinate', JSON.stringify({ kind: 'ground', at: { u: 6 } })],
    ['a non-finite coordinate', '{"kind":"ground","at":{"u":1e999,"v":3}}'],
    ['an unknown kind', JSON.stringify({ kind: 'floating', at: { u: 6, v: 3 } })],
    ['a spot inside the pond', JSON.stringify({ kind: 'ground', at: scene.features.pond.dock })],
    ['a spot outside the walls', JSON.stringify({ kind: 'ground', at: { u: -2, v: 4 } })],
    ['a spot on a bench', JSON.stringify({ kind: 'ground', at: scene.features.benchLeft.dock })],
    ['a dock on a feature with no dock rule', JSON.stringify({ kind: 'docked', feature: 'pond' })],
    ['company it does not keep', JSON.stringify({ kind: 'with', object: 'links' })],
    ['company with an unknown object', JSON.stringify({ kind: 'with', object: 'ghost' })],
    ['a dock on an unknown feature', JSON.stringify({ kind: 'docked', feature: 'volcano' })],
  ])('sends the object home on %s', (_, raw) => {
    expect(read({ 'garden:v2:hermes': raw }).hermes).toEqual(home('hermes'));
  });

  it('ignores stored ids that are no longer in the registry', () => {
    const layout = read({ 'garden:v2:ghost': JSON.stringify({ kind: 'ground', at: { u: 6, v: 3 } }) });
    expect(Object.keys(layout).sort()).toEqual(scene.objects.map((o) => o.id).sort());
  });

  it('follows a `was` alias and rewrites it under the current id', () => {
    const hub = storageHub({ 'garden:v2:prism': JSON.stringify({ kind: 'ground', at: { u: 6, v: 3 } }) });
    expect(open(hub.tab()).layout()['gql-tools']).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
    expect(hub.data.has('garden:v2:prism')).toBe(false);
    expect(JSON.parse(hub.data.get('garden:v2:gql-tools')!)).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
  });

  it('prefers the current id over an alias', () => {
    const layout = read({
      'garden:v2:gql-tools': JSON.stringify({ kind: 'ground', at: { u: 6, v: 3 } }),
      'garden:v2:prism': JSON.stringify({ kind: 'ground', at: { u: 4, v: 9 } }),
    });
    expect(layout['gql-tools']).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
  });

  it('migrates v1 pixel positions by inverting the projection, then drops the v1 key', () => {
    const at = { u: 6, v: 3 };
    const hub = storageHub({ 'garden:v1:me': JSON.stringify(toScreen(at)) });
    const layout = open(hub.tab()).layout();
    expect(layout.about.kind).toBe('ground');
    if (layout.about.kind === 'ground') {
      expect(layout.about.at.u).toBeCloseTo(6, 9);
      expect(layout.about.at.v).toBeCloseTo(3, 9);
    }
    expect(hub.data.has('garden:v1:me')).toBe(false);
    expect(hub.data.has('garden:v2:about')).toBe(true);
  });

  it('a session reopened on the same storage sees the same layout', () => {
    const hub = storageHub();
    const first = open(hub.tab());
    first.session.send({ type: 'arrange', object: 'about', to: 'hammock', env: day });
    first.session.send({ type: 'arrange', object: 'hermes', to: { u: 6, v: 3 }, env: day });
    expect(open(hub.tab()).layout()).toEqual(first.layout());
  });
});

describe('two tabs', () => {
  it('a drop in one tab shows up in the other', () => {
    const hub = storageHub();
    const a = open(hub.tab());
    const b = open(hub.tab());
    a.session.send({ type: 'arrange', object: 'about', to: 'hammock', env: day });
    expect(b.layout().about).toEqual({ kind: 'docked', feature: 'hammock' });
    expect(b.changes.at(-1)!.outcome).toBeUndefined();
  });

  it('tabs moving different objects do not clobber each other', () => {
    const hub = storageHub();
    const a = open(hub.tab());
    const b = open(hub.tab());
    a.session.send({ type: 'arrange', object: 'about', to: 'hammock', env: day });
    b.session.send({ type: 'arrange', object: 'hermes', to: { u: 6, v: 3 }, env: day });
    for (const t of [a, b, open(hub.tab())]) {
      expect(t.layout().about).toEqual({ kind: 'docked', feature: 'hammock' });
      expect(t.layout().hermes).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
    }
  });

  it('a remote move of the object being dragged waits until the gesture is cancelled', () => {
    const hub = storageHub();
    const a = open(hub.tab());
    const b = open(hub.tab());
    b.session.send({ type: 'begin', object: 'hermes' });
    a.session.send({ type: 'arrange', object: 'hermes', to: { u: 6, v: 3 }, env: day });
    expect(b.layout().hermes).toEqual(home('hermes'));
    b.session.send({ type: 'cancel' });
    expect(b.layout().hermes).toEqual({ kind: 'ground', at: { u: 6, v: 3 } });
  });

  it('when both tabs move the same object, the last drop wins everywhere', () => {
    const hub = storageHub();
    const a = open(hub.tab());
    const b = open(hub.tab());
    b.session.send({ type: 'begin', object: 'hermes' });
    a.session.send({ type: 'arrange', object: 'hermes', to: { u: 6, v: 3 }, env: day });
    b.session.send({ type: 'finish', at: { u: 2, v: 5 }, env: day });
    const last = { kind: 'ground', at: { u: 2, v: 5 } };
    expect(b.layout().hermes).toEqual(last);
    expect(a.layout().hermes).toEqual(last);
  });

  it('a reset in another tab sends objects home here', () => {
    const hub = storageHub();
    const a = open(hub.tab());
    const b = open(hub.tab());
    a.session.send({ type: 'arrange', object: 'about', to: 'hammock', env: day });
    a.session.send({ type: 'reset' });
    expect(b.layout().about).toEqual(home('about'));
  });

  it('a disposed session stops listening', () => {
    const hub = storageHub();
    const a = open(hub.tab());
    const b = open(hub.tab());
    b.session.dispose();
    a.session.send({ type: 'arrange', object: 'about', to: 'hammock', env: day });
    expect(b.layout().about).toEqual(home('about'));
  });
});

describe('pre-paint', () => {
  const stored = {
    'garden:v2:hermes': JSON.stringify({ kind: 'ground', at: { u: 6, v: 3 } }),
    'garden:v2:about': JSON.stringify({ kind: 'docked', feature: 'hammock' }),
    'garden:v2:blogs': '{broken',
  };

  it('readStoredPositions returns the drawn position of every stored object', () => {
    expect(readStoredPositions(scene, storageHub(stored).tab().storage!)).toEqual({ hermes: { u: 6, v: 3 }, about: scene.features.hammock.dock });
  });

  it('the inline script applies stored positions to [data-object] elements', () => {
    const styles = new Map<string, Map<string, string>>();
    const fakeDocument = {
      querySelectorAll: (sel: string) => {
        const id = sel.match(/data-object="([^"]+)"/)![1]!;
        const style = styles.get(id) ?? new Map<string, string>();
        styles.set(id, style);
        return [{ style: { setProperty: (k: string, v: string) => style.set(k, v) } }];
      },
    };
    Function('localStorage', 'document', prePaintScript(scene))(storageHub(stored).tab().storage, fakeDocument);
    expect(Object.fromEntries(styles.get('hermes')!)).toEqual({ '--u': '6', '--v': '3' });
    const dock: UV = scene.features.hammock.dock;
    expect(Object.fromEntries(styles.get('about')!)).toEqual({ '--u': String(dock.u), '--v': String(dock.v) });
    expect(styles.has('blogs')).toBe(false);
  });

  it('the inline script is silent when storage throws', () => {
    const throwing = { getItem: () => { throw new Error('SecurityError'); } };
    expect(() => Function('localStorage', 'document', prePaintScript(scene))(throwing, {})).not.toThrow();
  });
});
