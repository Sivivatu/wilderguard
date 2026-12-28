import { describe, expect, it, vi } from 'vitest';
import { BUILD_SLOTS, nearRegionPath } from '../src/region-geometry';
import { byDepth, sceneryForRegion } from '../src/scenery';

const regions = [0, 1, 2, 3, 4];

describe('raised region scenery', () => {
  it.each(regions)('keeps region %i roads, build pads and castle clear', regionIndex => {
    const props = sceneryForRegion(regionIndex);
    expect(props.length).toBeGreaterThanOrEqual(8);
    for (const prop of props) {
      // Check the whole upright sprite, not only its base, so nothing hides an orc.
      for (let up = 0; up <= prop.height; up += 8) {
        expect(nearRegionPath(regionIndex, prop.x, prop.y - up, 34), `${prop.sprite} hides the road`).toBe(false);
      }
      for (const slot of BUILD_SLOTS) expect(Math.hypot(slot.x - prop.x, slot.y - prop.y)).toBeGreaterThan(55);
      expect(prop.x > 960 && prop.y > 220 && prop.y < 460).toBe(false);
      // The terrain paintings have their own trees, walls and water around the border.
      expect(prop.x - prop.width / 2).toBeGreaterThanOrEqual(85);
      expect(prop.x + prop.width / 2).toBeLessThanOrEqual(1000);
      expect(prop.y - prop.height).toBeGreaterThanOrEqual(65);
      expect(prop.y).toBeLessThanOrEqual(515);
    }
  });

  it('places the same scenery every time and gives each region its own objects', async () => {
    vi.resetModules();
    const reloaded = await import('../src/scenery');
    expect(reloaded.sceneryForRegion(2)).not.toBe(sceneryForRegion(2));
    expect(reloaded.sceneryForRegion(2)).toEqual(sceneryForRegion(2));
    const sets = regions.map(index => [...new Set(sceneryForRegion(index).map(prop => prop.sprite))].sort().join());
    expect(new Set(sets).size).toBe(5);
  });

  it('falls back to the first region for an unknown region', () => {
    expect(sceneryForRegion(99)).toEqual(sceneryForRegion(0));
  });
});

describe('battlefield depth', () => {
  it('draws nearer objects over farther ones without changing the input', () => {
    const items = [{ y: 300, id: 'near' }, { y: 100, id: 'far' }, { y: 300, id: 'near-later' }];
    expect(byDepth(items).map(item => item.id)).toEqual(['far', 'near', 'near-later']);
    expect(items[0].id).toBe('near');
  });
});
