import { loadImage } from './load-image';

/** Bundled sprite pixels per battlefield unit. Keep in step with scripts/extract-iso-sprites.py. */
export const SPRITE_DENSITY = 1.5;
export const SPRITE_URLS = {
  'tower-archer': new URL('./assets/iso/tower-archer.png', import.meta.url).href,
  'tower-cannon': new URL('./assets/iso/tower-cannon.png', import.meta.url).href,
  'tower-frost': new URL('./assets/iso/tower-frost.png', import.meta.url).href,
  castle: new URL('./assets/iso/castle.png', import.meta.url).href,
  'soldier-1': new URL('./assets/iso/soldier-1.png', import.meta.url).href,
  'soldier-2': new URL('./assets/iso/soldier-2.png', import.meta.url).href,
  'soldier-3': new URL('./assets/iso/soldier-3.png', import.meta.url).href,
  pad: new URL('./assets/iso/pad.png', import.meta.url).href,
  oak: new URL('./assets/iso/oak.png', import.meta.url).href,
  boulder: new URL('./assets/iso/boulder.png', import.meta.url).href,
  crate: new URL('./assets/iso/crate.png', import.meta.url).href,
  fence: new URL('./assets/iso/fence.png', import.meta.url).href,
  stump: new URL('./assets/iso/stump.png', import.meta.url).href,
  pine: new URL('./assets/iso/pine.png', import.meta.url).href,
  'teal-tree': new URL('./assets/iso/teal-tree.png', import.meta.url).href,
  lantern: new URL('./assets/iso/lantern.png', import.meta.url).href,
  'snow-pine': new URL('./assets/iso/snow-pine.png', import.meta.url).href,
  ice: new URL('./assets/iso/ice.png', import.meta.url).href,
  'snow-rock': new URL('./assets/iso/snow-rock.png', import.meta.url).href,
  sandstone: new URL('./assets/iso/sandstone.png', import.meta.url).href,
  cactus: new URL('./assets/iso/cactus.png', import.meta.url).href,
  'dry-bush': new URL('./assets/iso/dry-bush.png', import.meta.url).href,
  column: new URL('./assets/iso/column.png', import.meta.url).href,
  'dead-tree': new URL('./assets/iso/dead-tree.png', import.meta.url).href,
  brazier: new URL('./assets/iso/brazier.png', import.meta.url).href,
} as const;
export type SpriteName = keyof typeof SPRITE_URLS;
export type SpriteArt = Record<SpriteName, HTMLImageElement>;
export const SPRITE_NAMES = Object.keys(SPRITE_URLS) as SpriteName[];

export async function loadSpriteArt(): Promise<SpriteArt> {
  const entries = await Promise.all(SPRITE_NAMES.map(async name =>
    [name, await loadImage(SPRITE_URLS[name], 'Battlefield artwork could not load. Reload to try again.')] as const));
  return Object.fromEntries(entries) as SpriteArt;
}
