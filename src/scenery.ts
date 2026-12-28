import { BUILD_SLOTS, nearRegionPath } from './region-geometry';
import type { SpriteName } from './sprite-art';

interface PropKind { readonly sprite: SpriteName; readonly width: number; readonly height: number }
export interface Prop extends PropKind { readonly x: number; readonly y: number }

// Sizes are in battlefield units and match the bundled sprites.
const prop = (sprite: SpriteName, width: number, height: number): PropKind => ({ sprite, width, height });
const BOULDER = prop('boulder', 39, 32);
const PINE = prop('pine', 44, 66);
const LANTERN = prop('lantern', 23, 46);
const REGION_PROPS: readonly (readonly PropKind[])[] = [
  [prop('oak', 61, 62), BOULDER, prop('fence', 30, 30), prop('crate', 31, 28), LANTERN],
  [prop('teal-tree', 62, 64), PINE, prop('stump', 27, 28), BOULDER, LANTERN],
  [prop('sandstone', 45, 58), prop('cactus', 37, 42), prop('dry-bush', 29, 30)],
  [prop('snow-pine', 47, 66), prop('ice', 32, 40), prop('snow-rock', 45, 32)],
  [prop('column', 31, 52), prop('dead-tree', 57, 58), prop('brazier', 23, 34), BOULDER],
];
const MAX_PROPS = 15;
const ATTEMPTS = 700;
const ROAD_CLEARANCE = 30;
const PAD_CLEARANCE = 58;
const PROP_SPACING = 58;
// Open ground inside the painted border of trees, walls and water.
const OPEN_GROUND = { left: 85, right: 1000, top: 65, bottom: 515 };
const CASTLE_AREA = { left: 955, top: 215, bottom: 470 };

function randomFor(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function isClear(regionIndex: number, candidate: Prop, placed: readonly Prop[]): boolean {
  const { x, y, width, height } = candidate;
  if (x - width / 2 < OPEN_GROUND.left || x + width / 2 > OPEN_GROUND.right || y - height < OPEN_GROUND.top || y > OPEN_GROUND.bottom) return false;
  if (x + width / 2 > CASTLE_AREA.left && y > CASTLE_AREA.top && y - height < CASTLE_AREA.bottom) return false;
  if (placed.some(other => Math.hypot(other.x - x, other.y - y) < PROP_SPACING)) return false;
  // Sample the full upright sprite so a treetop can never cover an orc or a build pad.
  const samples = Array.from({ length: Math.ceil(height / 8) + 1 }, (_, index) => y - Math.min(height, index * 8));
  return samples.every(sampleY => !nearRegionPath(regionIndex, x, sampleY, ROAD_CLEARANCE + width / 2)
    && BUILD_SLOTS.every(slot => Math.hypot(slot.x - x, slot.y - sampleY) > PAD_CLEARANCE));
}

function placeProps(kinds: readonly PropKind[], regionIndex: number): readonly Prop[] {
  const placed = Array.from({ length: ATTEMPTS }, (_, attempt) => attempt).reduce<readonly Prop[]>((props, attempt) => {
    if (props.length >= MAX_PROPS) return props;
    const seed = regionIndex * 5003 + attempt * 3;
    const kind = kinds[props.length % kinds.length];
    const candidate = { ...kind, x: Math.round(45 + randomFor(seed) * 1010), y: Math.round(80 + randomFor(seed + 1) * 500) };
    return isClear(regionIndex, candidate, props) ? [...props, candidate] : props;
  }, []);
  return Object.freeze(byDepth(placed));
}

/** Farther objects first, so whatever stands nearer the viewer is drawn on top. */
export function byDepth<T extends { readonly y: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.y - b.y);
}

const SCENERY = REGION_PROPS.map(placeProps);

export function sceneryForRegion(regionIndex: number): readonly Prop[] {
  return SCENERY[regionIndex] ?? SCENERY[0];
}
