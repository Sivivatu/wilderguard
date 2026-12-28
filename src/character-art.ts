import { pointOnPath, type Enemy } from './game';
import { enemySwing, FALL_SECONDS, LONG_AGO, soldierSprite, soldierSwing, strideAt, type ActorMotion, type Fallen } from './motion';
import type { OrcArt } from './orc-art';
import { drawPuppet, preparePuppet, type Pose } from './puppet';
import { RIGS, type RigName } from './rigs';
import { soldierPosition } from './soldier-art';
import type { Soldier } from './soldiers';
import { SPRITE_DENSITY, type SpriteArt } from './sprite-art';

type Context = CanvasRenderingContext2D;
export interface CharacterArt { readonly orcs: OrcArt; readonly sprites: SpriteArt }
const ORC_HEIGHT: Readonly<Record<Enemy['kind'], number>> = { clubber: 60, axeman: 66, thrower: 66, chieftain: 82 };
const ORC_FOOT = 8;
const SOLDIER_FOOT = 7;
const ORC_STRIDE = 36;
const SOLDIER_STRIDE = 28;
const FLINCH_SECONDS = .22;
const TOPPLE_SECONDS = .42;
const FADE_SECONDS = .35;

const isOrc = (name: RigName): name is Enemy['kind'] => name in ORC_HEIGHT;
const heightOf = (name: RigName) => isOrc(name) ? ORC_HEIGHT[name] : RIGS[name].height / SPRITE_DENSITY;
const imageOf = (name: RigName, art: CharacterArt) => isOrc(name) ? art.orcs[name] : art.sprites[name];

/** Cut every character while artwork loads, so none causes a hitch by first appearing mid-wave. */
export function prepareCharacters(art: CharacterArt) {
  for (const name of Object.keys(RIGS) as RigName[]) preparePuppet(imageOf(name, art), name);
}

function posture(motion: ActorMotion | undefined, stride: number, swing: number, time: number, seed: number, fallbackFacing: 1 | -1): Pose {
  const flinch = Math.max(0, 1 - (time - (motion?.hurtAt ?? LONG_AGO)) / FLINCH_SECONDS);
  return { facing: motion?.facing ?? fallbackFacing, stride, walk: motion?.walk ?? 0, swing,
    lean: Math.max(0, swing) * .16 + Math.min(0, swing) * .07 + (motion?.walk ?? 0) * .04 - flinch * .14,
    breath: Math.sin(time * 2.6 + seed) * .012, fall: 0 };
}

export function drawOrc(ctx: Context, enemy: Enemy, regionIndex: number, motion: ActorMotion | undefined, art: CharacterArt, time: number, isShadow: boolean) {
  const { x, y } = pointOnPath(enemy.distance, regionIndex);
  const pose = posture(motion, strideAt(enemy.distance + enemy.id * 7, ORC_STRIDE * ORC_HEIGHT[enemy.kind] / 60), enemySwing(enemy), time, enemy.id, 1);
  drawPuppet(ctx, art.orcs[enemy.kind], enemy.kind, x, y + ORC_FOOT, ORC_HEIGHT[enemy.kind], pose, isShadow);
}

export function drawSoldier(ctx: Context, soldier: Soldier, regionIndex: number, motion: ActorMotion | undefined, art: CharacterArt, time: number, isShadow: boolean) {
  const { x, y } = soldierPosition(soldier, regionIndex);
  const name = soldierSprite(soldier.level);
  const seed = soldier.id.endsWith('-1') ? 2 : 0;
  // Walking backwards along the road still means stepping forwards.
  const pose = posture(motion, strideAt(-soldier.distance, SOLDIER_STRIDE) + seed, soldierSwing(soldier, motion?.walk ?? 0), time, seed, -1);
  drawPuppet(ctx, imageOf(name, art), name, x, y + SOLDIER_FOOT, heightOf(name), pose, isShadow);
}

export function drawFallen(ctx: Context, body: Fallen, art: CharacterArt, time: number, isShadow: boolean) {
  const age = time - body.since; const drop = Math.min(1, age / TOPPLE_SECONDS);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (FALL_SECONDS - age) / FADE_SECONDS));
  // Accelerate like a falling weight, stopping flat on the ground.
  drawPuppet(ctx, imageOf(body.sprite, art), body.sprite, body.position.x, body.position.y + (isOrc(body.sprite) ? ORC_FOOT : SOLDIER_FOOT), heightOf(body.sprite),
    { facing: body.facing, stride: 0, walk: 0, swing: -drop * .8, lean: 0, breath: 0, fall: drop * drop * 1.45 }, isShadow);
  ctx.restore();
}
