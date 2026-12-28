import type { Tower, TowerType } from './game';
import { LONG_AGO, readiness, recoil, type TowerMotion } from './motion';
import { cutParts, type Part } from './puppet';
import type { Shape } from './rigs';
import { SPRITE_DENSITY, type SpriteArt } from './sprite-art';
import { drawStandingShadow, silhouette } from './sprite-draw';

type Context = CanvasRenderingContext2D;
const TOWER_BASE = 17;
const LEVEL_GROWTH = .06;
const RAISE_SECONDS = .45;
const SHAKE_SECONDS = .3;
const REST: TowerMotion = { level: 1, hp: 1, cooldown: 0, facing: 1, firedAt: LONG_AGO, hurtAt: LONG_AGO, raisedAt: LONG_AGO };

// Moving pieces, in sprite pixels.
const BARREL: Shape = [[23, 21], [33, 11], [40, 10], [72, 0], [92, 0], [92, 24], [84, 27], [64, 34], [50, 31], [45, 27], [36, 27], [26, 39], [22, 36]];
const BARREL_AXIS = { x: -.94, y: .34 } as const;
const BARREL_KICK = 9;
const BREECH_END = 62;
const MUZZLE = { x: 84, y: 11 } as const;
const FLASH = [[-3, -9, 13, '#f07a24'], [8, -16, 9, '#f07a24'], [15, -22, 5, '#ffb63d'], [12, -4, 6, '#ffb63d'], [1, -18, 6, '#ffb63d'], [0, -7, 9, '#ffd968'], [7, -12, 6, '#fff6cf'], [2, -5, 5, '#fff6cf']] as const;
const CRYSTAL: Shape = [[43, -1], [57, 14], [56, 30], [47, 33], [43, 23], [39, 33], [31, 31], [30, 14]];
const CRYSTAL_BASE = 33;
const CASTLE_FLAG: Shape = [[97, 2], [124, 2], [124, 17], [97, 17]];
const cache = new WeakMap<HTMLImageElement, { rest: Part; piece: Part }>();

function split(image: HTMLImageElement, shape: Shape, label: string) {
  const cached = cache.get(image);
  if (cached) return cached;
  const { rest, pieces } = cutParts(image, [shape], label);
  const parts = { rest, piece: pieces[0] };
  cache.set(image, parts);
  return parts;
}

/** Cut the moving pieces while artwork loads. */
export function prepareStructures(sprites: SpriteArt) {
  split(sprites['tower-cannon'], BARREL, 'tower-cannon');
  split(sprites['tower-frost'], CRYSTAL, 'tower-frost');
  split(sprites.castle, CASTLE_FLAG, 'castle');
}

const levelScale = (level: number) => 1 + (level - 1) * LEVEL_GROWTH;
/** Rise with a small overshoot when built or upgraded. */
function raiseScale(age: number) {
  const progress = Math.max(0, Math.min(1, age / RAISE_SECONDS));
  return progress === 1 ? 1 : 1 - (1 - progress) ** 2 * .55 + Math.sin(progress * Math.PI) * .1;
}

function drawArcher(ctx: Context, facing: 1 | -1, ready: number, time: number) {
  const breath = Math.round(Math.sin(time * 2.4) * .6);
  const pull = ready > .35 ? Math.round((ready - .35) / .65 * 5) : 0;
  ctx.save(); ctx.translate(42, 59 + breath); ctx.scale(facing, 1);
  // Red tunic and pale face stand out against the dark inside of the balcony.
  ctx.fillStyle = '#1d120c'; ctx.fillRect(-7, -2, 13, 11); ctx.fillRect(-9, 7, 17, 10);
  ctx.fillStyle = '#c9472f'; ctx.fillRect(-8, 8, 15, 9);
  ctx.fillStyle = '#e8694a'; ctx.fillRect(-8, 8, 6, 3);
  ctx.fillStyle = '#5f9a4c'; ctx.fillRect(-6, -1, 11, 4); ctx.fillRect(-6, 2, 4, 6);
  ctx.fillStyle = '#f2c79c'; ctx.fillRect(-2, 2, 7, 6);
  ctx.fillStyle = '#1d120c'; ctx.fillRect(2, 4, 2, 2);
  // Bow arm forward; the string hand draws back as the next arrow is readied.
  ctx.fillStyle = '#f2c79c'; ctx.fillRect(5, 9, 7, 3); ctx.fillRect(5 - pull, 9, 3, 3);
  ctx.fillStyle = '#ffd27a'; ctx.fillRect(12, 3, 2, 14); ctx.fillRect(10, 1, 2, 3); ctx.fillRect(10, 16, 2, 3);
  if (ready > .35) { ctx.fillStyle = '#ffffff'; ctx.fillRect(6 - pull, 10, 11 + pull, 1); }
  ctx.restore();
}

function drawPennant(ctx: Context, time: number) {
  for (let column = 0; column < 16; column += 1) {
    const wave = Math.round(Math.sin(time * 6 - column * .5) * column * .14);
    const height = 9 - Math.floor(column / 2.2);
    ctx.fillStyle = '#5a1f16'; ctx.fillRect(43 + column, wave, 1, height + 2);
    ctx.fillStyle = column % 6 < 3 ? '#d9553a' : '#b93f2b'; ctx.fillRect(43 + column, wave + 1, 1, height);
  }
}

function drawMuzzleBlast(ctx: Context, age: number) {
  if (age > .5) return;
  if (age < .1) {
    // Blocky star bursting up and out along the barrel.
    for (const [dx, dy, size, color] of FLASH) { ctx.fillStyle = color; ctx.fillRect(MUZZLE.x + dx, MUZZLE.y + dy, size, size); }
  }
  ctx.save(); ctx.globalAlpha *= (1 - age / .5) * .75;
  for (let puff = 0; puff < 5; puff += 1) {
    const drift = age * (26 + puff * 13); const size = 7 + age * 22 - puff;
    ctx.fillStyle = puff % 2 ? '#d8d6cc' : '#aeb0ac';
    ctx.fillRect(Math.round(MUZZLE.x + drift - size / 2), Math.round(MUZZLE.y - drift * .5 - puff * 3 - size / 2), size, size);
  }
  ctx.restore();
}

function drawCannon(ctx: Context, image: HTMLImageElement, age: number) {
  const { rest, piece } = split(image, BARREL, 'tower-cannon'); const kick = recoil(age) * BARREL_KICK;
  // Dark iron behind the breech keeps the ground from showing through the joint.
  const breech = BREECH_END - piece.left; const depth = piece.canvas.height;
  ctx.drawImage(silhouette(piece.canvas), 0, 0, breech, depth, piece.left, piece.top, breech, depth);
  // The barrel slides behind its bracket and the battlements.
  ctx.drawImage(piece.canvas, piece.left + BARREL_AXIS.x * kick, piece.top + BARREL_AXIS.y * kick);
  ctx.drawImage(rest.canvas, rest.left, rest.top);
  drawMuzzleBlast(ctx, age);
}

function drawFrost(ctx: Context, image: HTMLImageElement, age: number, ready: number, time: number) {
  const { rest, piece } = split(image, CRYSTAL, 'tower-frost'); const flash = recoil(age);
  const stretch = 1 + Math.sin(time * 2.2) * .025 + ready * .05 + flash * .16;
  ctx.save(); ctx.globalAlpha *= .07 + ready * .05 + flash * .14; ctx.fillStyle = '#8fe6ff';
  for (const ring of [1, .8, .6, .42]) { ctx.beginPath(); ctx.ellipse(43, 17, (30 + flash * 10) * ring, (32 + flash * 10) * ring, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  ctx.drawImage(image, 0, 0);
  ctx.save(); ctx.translate(0, CRYSTAL_BASE * (1 - stretch)); ctx.scale(1, stretch); ctx.drawImage(piece.canvas, piece.left, piece.top); ctx.restore();
  ctx.drawImage(rest.canvas, rest.left, rest.top); // The metal prongs stay in front of the crystal.
  // Ice motes circle the crystal and speed up as it charges.
  for (let mote = 0; mote < 4; mote += 1) {
    const angle = time * 1.8 + mote * Math.PI / 2;
    ctx.fillStyle = mote % 2 ? '#f2fdff' : '#9fe4fb';
    ctx.fillRect(Math.round(43 + Math.cos(angle) * 23), Math.round(16 + Math.sin(angle) * 7 - ready * 3), 3, 3);
  }
}

function drawLevelStuds(ctx: Context, x: number, y: number, level: number, scale: number) {
  for (let i = 0; i < level; i += 1) {
    const left = Math.round(x + (i - (level - 1) / 2) * 11 * scale - 4 * scale); const top = Math.round(y + (TOWER_BASE - 7) * scale);
    ctx.fillStyle = '#4b2f12'; ctx.fillRect(left - 1, top - 1, 9 * scale, 8 * scale);
    ctx.fillStyle = '#d9962f'; ctx.fillRect(left, top, 7 * scale, 6 * scale);
    ctx.fillStyle = '#ffe58c'; ctx.fillRect(left, top, 7 * scale, 3 * scale);
  }
}

export function drawTowerShadow(ctx: Context, x: number, y: number, tower: Tower, sprites: SpriteArt, motion = REST, time = 0) {
  drawStandingShadow(ctx, sprites[`tower-${tower.type}`], x, y + TOWER_BASE, levelScale(tower.level) * raiseScale(time - motion.raisedAt), tower.type === 'cannon' ? motion.facing : 1);
}

export function drawTower(ctx: Context, x: number, y: number, tower: Pick<Tower, 'type' | 'level' | 'cooldown'>, sprites: SpriteArt, motion = REST, time = 0, scale = 1) {
  const type: TowerType = tower.type; const image = sprites[`tower-${type}`];
  const age = time - motion.firedAt; const ready = readiness(tower);
  const size = scale * levelScale(tower.level) / SPRITE_DENSITY; const raise = raiseScale(time - motion.raisedAt);
  const shakeLeft = Math.max(0, 1 - (time - motion.hurtAt) / SHAKE_SECONDS);
  const squash = recoil(age) * (type === 'cannon' ? .045 : .015);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.translate(x + Math.sin(time * 70) * shakeLeft * 2, y + TOWER_BASE * scale);
  // The cannon turns to face its target; the round towers only turn what stands on top.
  ctx.scale(size * (type === 'cannon' ? motion.facing : 1) * (1 + squash), size * raise * (1 - squash));
  ctx.translate(-image.naturalWidth / 2, -image.naturalHeight);
  if (type === 'cannon') drawCannon(ctx, image, age);
  else if (type === 'frost') drawFrost(ctx, image, age, ready, time);
  else { drawPennant(ctx, time); ctx.drawImage(image, 0, 0); drawArcher(ctx, motion.facing, ready, time); }
  ctx.restore();
  drawLevelStuds(ctx, x, y, tower.level, scale);
}

export function drawCastle(ctx: Context, image: HTMLImageElement, x: number, baseY: number, time: number) {
  const { rest, piece } = split(image, CASTLE_FLAG, 'castle'); const flag = piece.canvas;
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.translate(x, baseY); ctx.scale(1 / SPRITE_DENSITY, 1 / SPRITE_DENSITY); ctx.translate(-image.naturalWidth / 2, -image.naturalHeight);
  ctx.drawImage(rest.canvas, rest.left, rest.top);
  for (let column = 0; column < flag.width; column += 1) {
    ctx.drawImage(flag, column, 0, 1, flag.height, piece.left + column, piece.top + Math.sin(time * 5 - column * .35) * column * .12, 1.2, flag.height);
  }
  ctx.restore();
}
