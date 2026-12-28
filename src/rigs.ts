import type { Enemy } from './game';

export type Shape = readonly (readonly [number, number])[];
export type RigName = Enemy['kind'] | 'soldier-1' | 'soldier-2' | 'soldier-3';
interface Leg { readonly shape: Shape; readonly top: number; readonly foot: number }
/** How one flat sprite divides into moving parts, in that sprite's own pixels. */
export interface Rig {
  readonly width: number; readonly height: number;
  /** Direction the artwork faces: -1 left, 1 right. */
  readonly facing: 1 | -1;
  /** Horizontal point that stands on the road. */
  readonly anchorX: number;
  readonly weapon: Shape; readonly pivot: readonly [number, number];
  /** Radians the weapon arm turns at full strike and at full wind-up. */
  readonly strike: number; readonly windup: number;
  readonly legs: readonly [Leg, Leg];
  /** Longest reach and lift of a foot. */
  readonly step: number; readonly lift: number;
}

const box = (left: number, top: number, right: number, bottom: number): Shape => [[left, top], [right, top], [right, bottom], [left, bottom]];
const leg = (left: number, top: number, right: number, bottom: number, foot: number): Leg => ({ shape: box(left, top, right, bottom), top, foot });

export const RIGS: Readonly<Record<RigName, Rig>> = {
  clubber: {
    width: 122, height: 176, facing: -1, anchorX: 72,
    weapon: [[0, 0], [40, 0], [36, 62], [44, 68], [44, 86], [38, 101], [0, 101]], pivot: [43, 76], strike: -1.15, windup: .4,
    legs: [leg(24, 118, 62, 162, 159), leg(80, 122, 122, 176, 176)], step: 17, lift: 11,
  },
  axeman: {
    width: 127, height: 176, facing: -1, anchorX: 75,
    weapon: [[0, 15], [33, 15], [32, 60], [41, 67], [42, 82], [44, 104], [0, 104]], pivot: [40, 73], strike: -1.05, windup: .4,
    legs: [leg(26, 122, 66, 160, 158), leg(82, 118, 127, 176, 176)], step: 17, lift: 11,
  },
  chieftain: {
    width: 128, height: 169, facing: -1, anchorX: 78,
    weapon: [[0, 4], [36, 4], [38, 58], [46, 66], [46, 84], [47, 109], [36, 109], [0, 90]], pivot: [45, 74], strike: -1, windup: .35,
    legs: [leg(30, 122, 67, 154, 152), leg(89, 120, 128, 169, 169)], step: 16, lift: 10,
  },
  thrower: {
    width: 169, height: 176, facing: 1, anchorX: 78,
    weapon: [[0, 0], [45, 0], [44, 40], [45, 68], [0, 68]], pivot: [46, 56], strike: 1.5, windup: -.3,
    legs: [leg(14, 118, 62, 172, 169), leg(88, 118, 142, 176, 176)], step: 16, lift: 10,
  },
  'soldier-1': {
    width: 68, height: 72, facing: -1, anchorX: 37,
    weapon: [[0, 0], [10, 0], [18, 29], [21, 32], [21, 48], [0, 48]], pivot: [22, 36], strike: -1.2, windup: .55,
    legs: [leg(14, 52, 32, 72, 70), leg(40, 55, 60, 72, 72)], step: 8, lift: 5,
  },
  'soldier-2': {
    width: 70, height: 74, facing: -1, anchorX: 38,
    weapon: [[0, 0], [9, 0], [19, 29], [21, 33], [21, 51], [0, 51]], pivot: [22, 38], strike: -1.2, windup: .55,
    legs: [leg(14, 56, 34, 74, 71), leg(42, 62, 60, 74, 74)], step: 8, lift: 5,
  },
  'soldier-3': {
    width: 73, height: 81, facing: -1, anchorX: 40,
    weapon: [[0, 0], [9, 0], [17, 27], [23, 35], [22, 58], [0, 58]], pivot: [23, 45], strike: -1.2, windup: .55,
    legs: [leg(16, 60, 35, 81, 79), leg(46, 67, 62, 81, 81)], step: 8, lift: 5,
  },
};

/** Whether the centre of pixel (x, y) lies inside the shape. */
export function contains(shape: Shape, x: number, y: number): boolean {
  const px = x + .5; const py = y + .5;
  return shape.reduce((inside, [ax, ay], index) => {
    const [bx, by] = shape[(index + shape.length - 1) % shape.length];
    const crosses = ay > py !== by > py && px < (bx - ax) * (py - ay) / (by - ay) + ax;
    return crosses ? !inside : inside;
  }, false);
}
