import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSpriteArt, SPRITE_NAMES, SPRITE_URLS } from '../src/sprite-art';

afterEach(() => vi.unstubAllGlobals());

function stubImages(failing?: string) {
  class FakeImage {
    onload?: () => void;
    onerror?: () => void;
    private url = '';
    get src() { return this.url; }
    set src(value: string) {
      this.url = value;
      queueMicrotask(() => failing && value.includes(failing) ? this.onerror?.() : this.onload?.());
    }
  }
  vi.stubGlobal('Image', FakeImage);
}

describe('isometric battlefield sprites', () => {
  it('bundles a distinct sprite file for every battlefield object', () => {
    expect(new Set(Object.values(SPRITE_URLS)).size).toBe(SPRITE_NAMES.length);
    for (const name of SPRITE_NAMES) expect(existsSync(`src/assets/iso/${name}.png`), name).toBe(true);
  });

  it('loads every sprite before resolving', async () => {
    stubImages();
    const sprites = await loadSpriteArt();
    expect(Object.keys(sprites).sort()).toEqual([...SPRITE_NAMES].sort());
    expect(sprites['tower-frost'].src).toBe(SPRITE_URLS['tower-frost']);
  });

  it('reports a failed sprite instead of allowing invisible defenses', async () => {
    stubImages('tower-cannon');
    await expect(loadSpriteArt()).rejects.toThrow('Battlefield artwork could not load');
  });
});
