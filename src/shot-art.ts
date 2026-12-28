import type { Shot } from './game';

type Context = CanvasRenderingContext2D;
const SHOT_LIFE = .2;
const MUZZLE_LIFT = 40;
// The cannonball leaves the barrel, which sticks out towards the target.
const CANNON_MUZZLE = 24;
const ARC = { archer: 14, cannon: 34, frost: 8 } as const;

function drawArrow(ctx: Context) {
  ctx.fillStyle = '#3b2616'; ctx.fillRect(-12, -2, 22, 4);
  ctx.fillStyle = '#c99c5c'; ctx.fillRect(-11, -1, 19, 2);
  ctx.fillStyle = '#e8eef0'; ctx.fillRect(8, -3, 5, 6);
  ctx.fillStyle = '#e8e3c6'; ctx.fillRect(-13, -4, 5, 2); ctx.fillRect(-13, 2, 5, 2);
}
function drawBall(ctx: Context) {
  ctx.fillStyle = '#191d20'; ctx.fillRect(-6, -4, 12, 8); ctx.fillRect(-4, -6, 8, 12);
  ctx.fillStyle = '#525c62'; ctx.fillRect(-4, -4, 6, 5);
  ctx.fillStyle = '#a9b4b8'; ctx.fillRect(-3, -4, 3, 2);
}
function drawShard(ctx: Context) {
  ctx.fillStyle = '#3d84b4'; ctx.fillRect(-9, -3, 17, 6); ctx.fillRect(-5, -5, 9, 10);
  ctx.fillStyle = '#aee8fb'; ctx.fillRect(-7, -2, 14, 3);
  ctx.fillStyle = '#f2fdff'; ctx.fillRect(1, -2, 6, 2);
}

function drawImpact(ctx: Context, x: number, y: number, type: 'archer' | 'cannon' | 'frost', progress: number) {
  const size = type === 'cannon' ? 26 : 13;
  const colors = type === 'frost' ? ['#f2fdff', '#83d3f0'] : type === 'cannon' ? ['#fff0b0', '#ef8b33'] : ['#fff8dc', '#d8bd83'];
  ctx.globalAlpha = 1 - progress * .7;
  for (let i = 0; i < 8; i += 1) {
    const angle = i * Math.PI / 4; const reach = size * progress; const block = i % 2 ? 4 : 6;
    ctx.fillStyle = colors[i % 2];
    ctx.fillRect(Math.round(x + Math.cos(angle) * reach) - block / 2, Math.round(y + Math.sin(angle) * reach * .6) - block / 2, block, block);
  }
}

/** Tower shots fly in a shallow arc from the tower top instead of a flat beam. */
export function drawTowerShot(ctx: Context, shot: Shot, side: 1 | -1) {
  if (shot.type === 'axe') return;
  const progress = Math.max(0, Math.min(1, 1 - shot.life / SHOT_LIFE));
  const from = { x: shot.from.x + (shot.type === 'cannon' ? side * CANNON_MUZZLE : 0), y: shot.from.y - MUZZLE_LIFT }; const to = { x: shot.to.x, y: shot.to.y - 20 };
  const flight = Math.min(1, progress / .65);
  ctx.save();
  if (flight < 1) {
    const x = from.x + (to.x - from.x) * flight; const y = from.y + (to.y - from.y) * flight - Math.sin(flight * Math.PI) * ARC[shot.type];
    const slope = to.y - from.y - Math.cos(flight * Math.PI) * Math.PI * ARC[shot.type];
    ctx.translate(x, y);
    if (shot.type === 'cannon') drawBall(ctx);
    else { ctx.rotate(Math.atan2(slope, to.x - from.x)); if (shot.type === 'archer') drawArrow(ctx); else drawShard(ctx); }
  } else drawImpact(ctx, to.x, to.y, shot.type, (progress - .65) / .35);
  ctx.restore();
}
