import { SPRITE_DENSITY } from './sprite-art';

type Context = CanvasRenderingContext2D;
const SHADOW_COLOR = '#14251c';
export const SHADOW_ALPHA = .3;
/** Lays an upright sprite along the ground, away from the upper-left light. */
export const SHADOW_SHEAR = { x: -.6, y: -.22 } as const;
const shadows = new WeakMap<HTMLImageElement | HTMLCanvasElement, HTMLCanvasElement>();

export function silhouette(image: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  const cached = shadows.get(image);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  canvas.height = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = SHADOW_COLOR; ctx.fillRect(0, 0, canvas.width, canvas.height);
  shadows.set(image, canvas);
  return canvas;
}

/** Cast the sprite's own outline across the ground, away from the upper-left light. */
function drawCastShadow(ctx: Context, image: HTMLImageElement, left: number, baseY: number, width: number, height: number, side: 1 | -1) {
  ctx.save();
  ctx.translate(left, baseY); ctx.transform(1, 0, SHADOW_SHEAR.x, SHADOW_SHEAR.y, 0, 0);
  if (side === -1) { ctx.translate(width, 0); ctx.scale(-1, 1); }
  ctx.globalAlpha *= SHADOW_ALPHA; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(silhouette(image), 0, -height, width, height);
  ctx.restore();
}

function standingBounds(image: HTMLImageElement, x: number, scale: number) {
  const width = image.naturalWidth / SPRITE_DENSITY * scale;
  return { left: x - width / 2, width, height: image.naturalHeight / SPRITE_DENSITY * scale };
}

export function drawStandingShadow(ctx: Context, image: HTMLImageElement, x: number, baseY: number, scale = 1, side: 1 | -1 = 1) {
  const { left, width, height } = standingBounds(image, x, scale);
  drawCastShadow(ctx, image, left, baseY - 6 * scale, width, height, side);
}

/** Draw a bundled sprite standing on (x, baseY). Shadows are a separate, earlier pass. */
export function drawStanding(ctx: Context, image: HTMLImageElement, x: number, baseY: number, scale = 1) {
  const { left, width, height } = standingBounds(image, x, scale);
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.drawImage(image, left, baseY - height, width, height);
  ctx.restore();
}
