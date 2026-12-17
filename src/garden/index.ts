// The core's public surface. Code outside src/garden imports from here (and projection.css) only;
// boundary.test.ts enforces it.

export { pictureOf, scene, transitionName } from './definition';
export type { EnvPredicate, Feature, FeatureId, FeatureReaction, FeatureSprite, GardenObject, Interaction, Light, Meeting, ObjectId, Scene, Settle } from './definition';
export type { WallSegment, WallWear, World } from './world';

export { openSession, whereIs, homeOf, standsAt, targetAt, readStoredPositions, prePaintScript } from './session';
export type { Command, Gesture, Layout, Outcome, Placement, Session, Snapshot, Target } from './session';

export { watchEnvironment, deriveEnvironment, parseOverride } from './environment';
export type { Environment, Override, ParticleKind, Phase, Weather } from './environment';

export { TILE, WORLD, toGrid, toScreen, uv, setUV, worldVars } from './space';
export type { Point, UV, Polygon } from './space';

export { checkArtSet, requiredClips, WALL_SPRITE } from './art';
export type { ArtSet, Clip, SpriteArt, SpriteName } from './art';

export { anyVisitor, hauntOf, nextVisit, parseVisit, planVisit, poseAt, restSpot, wildlife } from './wildlife';
export type { Footprint, Haunt, Pose, Species, Step, Visit, Visitor } from './wildlife';
