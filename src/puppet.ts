import { legPose } from './motion';
import { contains, RIGS, type RigName, type Shape } from './rigs';
import { silhouette, SHADOW_ALPHA, SHADOW_SHEAR } from './sprite-draw';

type Context = CanvasRenderingContext2D;
/** A cut-out piece, trimmed to its own pixels, and where it sits in the original sprite. */
export interface Part { readonly canvas: HTMLCanvasElement; readonly left: number; readonly top: number }
interface PuppetParts { readonly body: Part; readonly weapon: Part; readonly legs: readonly Part[] }
export interface Pose {
  readonly facing: 1 | -1;
  /** Radians through the walk cycle, and how much of a full stride to show. */
  readonly stride: number; readonly walk: number;
  /** 1 full strike, -1 fully raised. */
  readonly swing: number;
  /** Lean along the facing direction; negative leans back. */
  readonly lean: number;
  readonly breath: number;
  /** Radians toppled backwards. */
  readonly fall: number;
}
const WALK_BOB = 4;
const ARM_SWAY = .1;
const cache = new WeakMap<HTMLImageElement, PuppetParts>();

/** Split an image into one canvas per shape, plus what is left over. */
export function cutParts(image: HTMLImageElement, shapes: readonly Shape[], label: string): { rest: Part; pieces: Part[] } {
  const width = image.naturalWidth; const height = image.naturalHeight;
  const source = document.createElement('canvas'); source.width = width; source.height = height;
  const sourceContext = source.getContext('2d')!;
  sourceContext.imageSmoothingEnabled = false; sourceContext.drawImage(image, 0, 0);
  const pixels = sourceContext.getImageData(0, 0, width, height);
  const bounded = shapes.map(shape => ({ shape, left: Math.min(...shape.map(([x]) => x)), right: Math.max(...shape.map(([x]) => x)),
    top: Math.min(...shape.map(([, y]) => y)), bottom: Math.max(...shape.map(([, y]) => y)) }));
  const ownerAt = (x: number, y: number) => bounded.findIndex(({ shape, left, right, top, bottom }) =>
    x >= left - 1 && x <= right && y >= top - 1 && y <= bottom && contains(shape, x, y));
  const owners = Array.from({ length: width * height }, (_, index) =>
    pixels.data[index * 4 + 3] ? ownerAt(index % width, Math.floor(index / width)) : -1);
  const [rest, ...pieces] = [-1, ...shapes.keys()].map(owner => {
    const layer = new ImageData(new Uint8ClampedArray(pixels.data), width, height);
    let left = width; let top = height; let right = 0; let bottom = 0;
    owners.forEach((actual, index) => {
      if (actual !== owner) { layer.data[index * 4 + 3] = 0; return; }
      if (!layer.data[index * 4 + 3]) return;
      const x = index % width; const y = Math.floor(index / width);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    });
    // Empty margins still cost time on every draw, so keep only the piece itself.
    const canvas = document.createElement('canvas'); canvas.dataset.part = label;
    canvas.width = Math.max(1, right - left + 1); canvas.height = Math.max(1, bottom - top + 1);
    canvas.getContext('2d')!.putImageData(layer, -left, -top);
    return { canvas, left, top };
  });
  return { rest, pieces };
}

export function preparePuppet(image: HTMLImageElement, name: RigName): PuppetParts {
  const cached = cache.get(image);
  if (cached) return cached;
  const rig = RIGS[name];
  const { rest, pieces: [weapon, ...legs] } = cutParts(image, [rig.weapon, ...rig.legs.map(leg => leg.shape)], name);
  const parts = { body: rest, weapon, legs };
  cache.set(image, parts);
  return parts;
}

/** Draw a character standing on (x, baseY). The shadow uses the same pose, laid along the ground. */
export function drawPuppet(ctx: Context, image: HTMLImageElement, name: RigName, x: number, baseY: number, height: number, pose: Pose, isShadow = false) {
  const rig = RIGS[name]; const parts = preparePuppet(image, name);
  const paint = (part: Part) => ctx.drawImage(isShadow ? silhouette(part.canvas) : part.canvas, part.left, part.top);
  const scale = height / rig.height;
  const bob = Math.abs(Math.sin(pose.stride)) * pose.walk * rig.lift / 11 * WALK_BOB;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x, baseY);
  if (isShadow) { ctx.globalAlpha *= SHADOW_ALPHA; ctx.transform(1, 0, SHADOW_SHEAR.x, SHADOW_SHEAR.y, 0, 0); }
  ctx.rotate(-pose.facing * pose.fall);
  ctx.scale(pose.facing === rig.facing ? scale : -scale, scale);
  ctx.translate(-rig.anchorX, -rig.height);
  rig.legs.forEach((leg, index) => {
    const { reach, lift } = legPose(pose.stride + index * Math.PI, pose.walk);
    const length = leg.foot - leg.top;
    const slant = reach * rig.step * rig.facing / length;
    const stretch = (length + bob - lift * rig.lift) / length;
    ctx.save();
    // Pinned at the hip line, so the leg bends from the body without opening a gap.
    ctx.transform(1, 0, slant, stretch, -slant * leg.top, leg.top - bob - stretch * leg.top);
    paint(parts.legs[index]);
    ctx.restore();
  });
  const hip = Math.max(...rig.legs.map(leg => leg.top));
  const lean = -pose.lean * rig.facing; const rise = 1 + pose.breath;
  ctx.transform(1, 0, lean, rise, -lean * hip, hip - bob - rise * hip);
  paint(parts.body);
  const swing = pose.swing >= 0 ? pose.swing * rig.strike : -pose.swing * rig.windup;
  ctx.translate(rig.pivot[0], rig.pivot[1]);
  ctx.rotate(swing + Math.sin(pose.stride) * pose.walk * ARM_SWAY);
  ctx.translate(-rig.pivot[0], -rig.pivot[1]);
  paint(parts.weapon);
  ctx.restore();
}
