import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contains, RIGS, type RigName } from '../src/rigs';

const files: Record<RigName, string> = {
  clubber: 'orc-clubber', axeman: 'orc-axeman', chieftain: 'orc-chieftain', thrower: 'orc-thrower',
  'soldier-1': 'iso/soldier-1', 'soldier-2': 'iso/soldier-2', 'soldier-3': 'iso/soldier-3',
};

describe('character rigs', () => {
  it.each(Object.entries(files))('%s joints match its bundled sprite', (name, file) => {
    const png = readFileSync(`src/assets/${file}.png`); const width = png.readUInt32BE(16); const height = png.readUInt32BE(20);
    const rig = RIGS[name as RigName];
    expect([rig.width, rig.height]).toEqual([width, height]);
    const [x, y] = rig.pivot;
    expect(x > 0 && x < width && y > 0 && y < height).toBe(true);
    for (const leg of rig.legs) {
      expect(leg.top).toBeGreaterThan(y);
      expect(leg.foot).toBeLessThanOrEqual(height);
      // Every part of a leg hangs below its joint, so the seam stays closed as it swings.
      for (const point of leg.shape) expect(point[1]).toBeGreaterThanOrEqual(leg.top);
    }
  });

  it('assigns no pixel to two moving parts', () => {
    for (const rig of Object.values(RIGS)) {
      for (let y = 0; y < rig.height; y += 1) for (let x = 0; x < rig.width; x += 1) {
        const owners = [rig.weapon, ...rig.legs.map(leg => leg.shape)].filter(shape => contains(shape, x, y)).length;
        if (owners > 1) throw new Error(`${x},${y} belongs to ${owners} parts`);
      }
    }
  });
});
