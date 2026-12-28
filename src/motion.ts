import { SLOTS, towerStats, type Enemy, type GameState, type Point, type Tower } from './game';
import { pathForRegion, pathLengthForRegion, pointOnRegionPath } from './region-geometry';
import type { RigName } from './rigs';
import { soldierPosition } from './soldier-art';
import { soldierStats, type Soldier } from './soldiers';

type Direction = 1 | -1;
export interface ActorMotion {
  readonly sprite: RigName; readonly distance: number; readonly position: Point;
  readonly hp: number; readonly facing: Direction; readonly aimUntil: number;
  /** 0 standing, 1 walking at full stride. */
  readonly walk: number; readonly hurtAt: number;
}
export interface TowerMotion {
  readonly level: number; readonly hp: number; readonly cooldown: number;
  readonly facing: Direction; readonly firedAt: number; readonly hurtAt: number; readonly raisedAt: number;
}
export interface Fallen { readonly sprite: RigName; readonly position: Point; readonly facing: Direction; readonly since: number }
/** What the renderer remembers between frames. Combat never reads this. */
export interface Motion {
  readonly time: number; readonly region: number; readonly elapsed: number;
  readonly enemies: ReadonlyMap<number, ActorMotion>;
  readonly soldiers: ReadonlyMap<string, ActorMotion>;
  readonly towers: ReadonlyMap<string, TowerMotion>;
  readonly fallen: readonly Fallen[];
}

export const LONG_AGO = -1000;
export const FALL_SECONDS = .9;
const WALK_EASE = 12;
const MIN_SIDEWAYS = .15;
const AIM_SECONDS = .6;
const CASTLE_ARRIVAL = 14;
const MELEE_SECONDS = 1;
const THROW_SECONDS = 2;
/** Share of an attack spent on the blow itself and lowering the weapon again. */
const FOLLOW_THROUGH = .5;

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Piecewise-linear curve through [position, value] points. */
function curve(points: readonly (readonly [number, number])[], at: number): number {
  const next = points.findIndex(([position]) => position >= at);
  if (next === -1) return points[points.length - 1][1];
  if (next === 0) return points[0][1];
  const [x0, y0] = points[next - 1]; const [x1, y1] = points[next];
  return y0 + (y1 - y0) * (at - x0) / (x1 - x0);
}

const SWING = [[0, -.6], [.07, 1], [.2, .9], [.42, 0], [.62, 0], [.94, -1], [1, -.6]] as const;
/** Weapon position through one attack: 1 is a full strike, -1 is fully raised. */
export const attackSwing = (progress: number) => curve(SWING, clamp(progress));

const RECOIL = [[0, 0], [.05, 1], [.12, .9], [.5, 0]] as const;
export const recoil = (age: number) => age < 0 ? 0 : curve(RECOIL, age);

export const strideAt = (distance: number, strideLength: number) => distance / strideLength * Math.PI * 2;

/** A foot plants and slides back under the body, then lifts to come forward. */
export function legPose(phase: number, walk: number) {
  return { reach: Math.cos(phase) * walk, lift: Math.max(0, -Math.sin(phase)) * walk };
}

/** Which way a traveller looks. Near-vertical stretches keep the direction it arrived with. */
const ROAD_SEGMENTS = Array.from({ length: 5 }, (_, region) => pathForRegion(region).slice(1).map((end, index) => {
  const start = pathForRegion(region)[index];
  return { dx: end.x - start.x, length: Math.hypot(end.x - start.x, end.y - start.y) };
}));

export function facingAt(regionIndex: number, distance: number, travel: Direction): Direction {
  const segments = ROAD_SEGMENTS[regionIndex] ?? ROAD_SEGMENTS[0];
  let current = 0; let remaining = distance;
  while (current < segments.length - 1 && remaining > segments[current].length) { remaining -= segments[current].length; current += 1; }
  for (let index = current; index >= 0 && index < segments.length; index -= travel) {
    const { dx, length } = segments[index];
    if (Math.abs(dx) >= length * MIN_SIDEWAYS) return dx * travel > 0 ? 1 : -1;
  }
  return travel;
}

/** Swing from an attack cooldown, or 0 when this character is not fighting. */
export function enemySwing(enemy: Enemy): number {
  const melee = 1 - (enemy.meleeCooldown ?? 0) / MELEE_SECONDS;
  // A blow that fells the last soldier ends the fight, but its follow-through still shows.
  if (enemy.engaged || melee < FOLLOW_THROUGH) return attackSwing(melee);
  if (enemy.kind === 'thrower' && (enemy.rangedCooldown ?? 0) > 0) return attackSwing(1 - enemy.rangedCooldown! / THROW_SECONDS);
  return 0;
}
export function soldierSwing(soldier: Soldier, walk: number): number {
  if (soldier.cooldown <= 0) return 0;
  const swing = attackSwing(1 - soldier.cooldown / soldierStats(soldier.level).interval);
  // Marching on means there is nobody left to raise the sword at.
  return swing < 0 ? swing * (1 - walk) : swing;
}
export const soldierSprite = (level: number): RigName => level >= 3 ? 'soldier-3' : level === 2 ? 'soldier-2' : 'soldier-1';

/** Seconds of animation in one frame: none while paused, double during a wave at 2× speed. */
export const animationStep = (dt: number, isPaused: boolean, phase: GameState['phase'], speed: number) => isPaused ? 0 : phase === 'wave' ? dt * speed : dt;

export function createMotion(): Motion {
  return { time: LONG_AGO, region: -1, elapsed: 0, enemies: new Map(), soldiers: new Map(), towers: new Map(), fallen: [] };
}

function advanceActor(previous: ActorMotion | undefined, next: { sprite: RigName; distance: number; position: Point; hp: number; region: number; travel: Direction }, time: number, dt: number): ActorMotion {
  const { sprite, distance, position, hp, region, travel } = next;
  if (!previous) return { sprite, distance, position, hp, facing: facingAt(region, distance, travel), aimUntil: LONG_AGO, walk: 1, hurtAt: LONG_AGO };
  const goal = distance !== previous.distance ? 1 : 0;
  return { sprite, distance, position, hp, aimUntil: previous.aimUntil,
    facing: time < previous.aimUntil ? previous.facing : facingAt(region, distance, travel),
    walk: previous.walk + (goal - previous.walk) * Math.min(1, dt * WALK_EASE),
    hurtAt: hp < previous.hp ? time : previous.hurtAt };
}

function advanceEnemy(previous: ActorMotion | undefined, enemy: Enemy, state: GameState, time: number, dt: number): ActorMotion {
  const actor = advanceActor(previous, { sprite: enemy.kind, distance: enemy.distance, position: pointOnRegionPath(state.regionIndex, enemy.distance), hp: enemy.hp, region: state.regionIndex, travel: 1 }, time, dt);
  if (enemy.kind !== 'thrower' || time < actor.aimUntil) return actor;
  const shot = state.shots.find(candidate => candidate.type === 'axe' && Math.hypot(candidate.from.x - actor.position.x, candidate.from.y + 22 - actor.position.y) < 4);
  return shot ? { ...actor, facing: shot.to.x < shot.from.x ? -1 : 1, aimUntil: time + AIM_SECONDS } : actor;
}

function advanceTower(previous: TowerMotion | undefined, tower: Tower, state: GameState, time: number, isRestored: boolean): TowerMotion {
  const { level, hp, cooldown } = tower;
  if (!previous) return { level, hp, cooldown, facing: 1, firedAt: LONG_AGO, hurtAt: LONG_AGO, raisedAt: isRestored ? LONG_AGO : time };
  const slot = SLOTS.find(candidate => candidate.id === tower.slotId);
  const hasFired = cooldown > previous.cooldown;
  const shot = hasFired ? state.shots.filter(candidate => candidate.type === tower.type && candidate.from.x === slot?.x && candidate.from.y === slot.y - 27).pop() : undefined;
  return { level, hp, cooldown,
    facing: shot ? shot.to.x < shot.from.x ? -1 : 1 : previous.facing,
    firedAt: hasFired ? time : previous.firedAt,
    hurtAt: hp < previous.hp ? time : previous.hurtAt,
    raisedAt: level > previous.level ? time : previous.raisedAt };
}

function newlyFallen(motion: Motion, state: GameState, time: number): Fallen[] {
  if (state.phase === 'defeat') return [];
  const lastStep = pathLengthForRegion(state.regionIndex) - CASTLE_ARRIVAL;
  const living = new Set(state.enemies.map(enemy => enemy.id));
  const orcs = [...motion.enemies].filter(([id, actor]) => !living.has(id) && actor.distance >= 0 && actor.distance < lastStep).map(([, actor]) => actor);
  // Survivors also leave the field when a wave ends, so only mid-wave losses fall.
  const standing = new Set(state.soldiers.map(soldier => soldier.id));
  const soldiers = state.phase === 'wave' ? [...motion.soldiers].filter(([id]) => !standing.has(id)).map(([, actor]) => actor) : [];
  return [...orcs, ...soldiers].map(({ sprite, position, facing }) => ({ sprite, position, facing, since: time }));
}

/** Compare this frame with the last to find steps, blows, shots and falls worth animating. */
export function advanceMotion(motion: Motion, state: GameState, time: number): Motion {
  if (time === motion.time) return motion;
  const isNewBattle = motion.region !== state.regionIndex || state.elapsed < motion.elapsed;
  const last = isNewBattle ? createMotion() : motion;
  const dt = Math.max(0, time - last.time);
  return {
    time, region: state.regionIndex, elapsed: state.elapsed,
    enemies: new Map(state.enemies.map(enemy => [enemy.id, advanceEnemy(last.enemies.get(enemy.id), enemy, state, time, dt)])),
    soldiers: new Map(state.soldiers.map(soldier => [soldier.id, advanceActor(last.soldiers.get(soldier.id),
      { sprite: soldierSprite(soldier.level), distance: soldier.distance, position: soldierPosition(soldier, state.regionIndex), hp: soldier.hp, region: state.regionIndex, travel: -1 }, time, dt)])),
    towers: new Map(state.towers.map(tower => [tower.id, advanceTower(last.towers.get(tower.id), tower, state, time, isNewBattle)])),
    fallen: [...last.fallen.filter(body => time - body.since < FALL_SECONDS), ...newlyFallen(last, state, time)],
  };
}

/** Seconds between shots, used to show the crystal and archer readying the next one. */
export const readiness = (tower: Pick<Tower, 'type' | 'level' | 'cooldown'>) => 1 - clamp(tower.cooldown / towerStats(tower.type, tower.level).interval);
