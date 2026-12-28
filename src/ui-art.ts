/** Volumetric artwork used by the interface, matching the battlefield sprites. */
export const KINGDOM_MAP_URL = new URL('./assets/iso/kingdom-map.png', import.meta.url).href;
export const GAME_ICON_URLS: Readonly<Record<string, string>> = {
  gem: new URL('./assets/iso/icon-gem.png', import.meta.url).href,
  flame: new URL('./assets/iso/icon-meteor.png', import.meta.url).href,
  snowflake: new URL('./assets/iso/icon-freeze.png', import.meta.url).href,
  heart: new URL('./assets/iso/icon-heal.png', import.meta.url).href,
};
/** Region positions on the kingdom map, as percentages of its width and height. */
export const REGION_MARKERS = [
  { left: 22, top: 50 }, { left: 40, top: 34 }, { left: 60, top: 60 }, { left: 60, top: 22 }, { left: 84, top: 27 },
] as const;
