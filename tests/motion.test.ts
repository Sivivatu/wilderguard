import { describe, expect, it } from 'vitest';
import { createGame, pointOnPath, SLOTS, type Enemy, type GameState, type Tower } from '../src/game';
import { advanceMotion, animationStep, attackSwing, createMotion, enemySwing, facingAt, FALL_SECONDS, legPose, recoil, soldierSwing, strideAt } from '../src/motion';
import { soldierPosition } from '../src/soldier-art';
import type { Soldier } from '../src/soldiers';

const orc = (overrides: Partial<Enemy> = {}): Enemy => ({ id: 100, distance: 200, hp: 50, maxHp: 50, speed: 40, kind: 'clubber', slow: 0, ...overrides });
const soldier = (overrides: Partial<Soldier> = {}): Soldier => ({ id: 'squad-0', deploymentId: 'squad', towerId: 't', distance: 300, hp: 50, maxHp: 50, level: 1, cooldown: 0, ...overrides });
const tower = (overrides: Partial<Tower> = {}): Tower => ({ id: 'tower-1', slotId: 1, type: 'cannon', level: 1, cooldown: 0, hp: 220, maxHp: 220, ...overrides });
const wave = (overrides: Partial<GameState> = {}): GameState => ({ ...createGame(0), phase: 'wave', wave: 1, elapsed: 1, ...overrides });
const play = (states: GameState[], step = .1) => states.reduce((motion, state, index) => advanceMotion(motion, state, index * step), createMotion());

describe('walking', () => {
  it('moves the legs with distance travelled, so slowed orcs step more slowly', () => {
    expect(strideAt(34, 34)).toBeCloseTo(Math.PI * 2);
    expect(strideAt(17, 34)).toBeCloseTo(Math.PI);
  });
  it('puts one foot forward while the other goes back, and only lifts the one coming forward', () => {
    for (let phase = 0; phase < Math.PI * 2; phase += .2) {
      const left = legPose(phase, 1); const right = legPose(phase + Math.PI, 1);
      expect(left.reach).toBeCloseTo(-right.reach);
      expect(Math.min(left.lift, right.lift)).toBeCloseTo(0);
    }
  });
  it('stands still when not walking', () => {
    expect(Math.abs(legPose(1, 0).reach)).toBe(0);
    expect(Math.abs(legPose(4, 0).lift)).toBe(0);
  });
  it('eases into a walk when an orc moves and back to standing when it is blocked', () => {
    const moving = play(Array.from({ length: 8 }, (_, i) => wave({ enemies: [orc({ distance: 200 + i * 4 })] })));
    expect(moving.enemies.get(100)!.walk).toBeGreaterThan(.9);
    const blocked = Array.from({ length: 8 }, () => wave({ enemies: [orc({ distance: 228, engaged: true })] }))
      .reduce((motion, state, i) => advanceMotion(motion, state, .8 + i * .1), moving);
    expect(blocked.enemies.get(100)!.walk).toBeLessThan(.1);
  });
  it('holds every pose while time is paused', () => {
    const states = [wave({ enemies: [orc()] }), wave({ enemies: [orc({ distance: 204 })] })];
    const motion = play(states);
    expect(advanceMotion(motion, states[1], .1)).toBe(motion);
  });
});

describe('facing', () => {
  it('turns orcs along the road and soldiers the opposite way', () => {
    expect(facingAt(0, 50, 1)).toBe(1);
    expect(facingAt(0, 50, -1)).toBe(-1);
  });
  it('turns around where Frostfall road doubles back', () => {
    const directions = new Set(Array.from({ length: 140 }, (_, i) => facingAt(3, i * 12, 1)));
    expect(directions).toEqual(new Set([1, -1]));
  });
  it('keeps the previous direction on a vertical stretch instead of flickering', () => {
    // Greenfields climbs straight up from (245, 250) to (245, 170).
    const climbing = Array.from({ length: 200 }, (_, i) => i * 6).filter(d => Math.abs(pointOnPath(d).x - 245) < .01);
    expect(climbing.length).toBeGreaterThan(5);
    for (const distance of climbing) expect(facingAt(0, distance, 1)).toBe(1);
  });
});

describe('attacks', () => {
  it('lands the blow just after damage, then winds up before the next one', () => {
    expect(attackSwing(.07)).toBeCloseTo(1);
    expect(attackSwing(.5)).toBeCloseTo(0);
    expect(attackSwing(.94)).toBeLessThan(-.9);
  });
  it('finishes a blow that fells the last soldier in reach', () => {
    expect(enemySwing(orc({ engaged: false, meleeCooldown: .93 }))).toBeGreaterThan(.9);
    expect(enemySwing(orc({ engaged: false, meleeCooldown: .1 }))).toBe(0);
    expect(enemySwing(orc({ engaged: true, meleeCooldown: .06 }))).toBeLessThan(-.9);
  });
  it('lowers the sword once a soldier marches on', () => {
    expect(soldierSwing(soldier({ cooldown: .05 }), 0)).toBeLessThan(-.9);
    expect(Math.abs(soldierSwing(soldier({ cooldown: .05 }), 1))).toBe(0);
    expect(soldierSwing(soldier(), 0)).toBe(0);
  });
  it('winds up and throws while an axe thrower keeps walking', () => {
    expect(enemySwing(orc({ kind: 'thrower', rangedCooldown: 1.86 }))).toBeGreaterThan(.9);
    expect(enemySwing(orc({ kind: 'thrower', rangedCooldown: .12 }))).toBeLessThan(-.9);
  });
  it('recoils the cannon at once and settles again', () => {
    expect(recoil(.05)).toBeCloseTo(1);
    expect(recoil(.25)).toBeGreaterThan(0);
    expect(recoil(1)).toBe(0);
    expect(recoil(-1)).toBe(0);
  });
  it('notices a tower firing and which side its target is on', () => {
    const slot = SLOTS.find(candidate => candidate.id === 1)!;
    const shot = { from: { x: slot.x, y: slot.y - 27 }, to: { x: slot.x - 80, y: slot.y }, type: 'cannon' as const, life: .2 };
    const motion = play([wave({ towers: [tower()] }), wave({ towers: [tower({ cooldown: 1.65 })], shots: [shot] })]);
    expect(motion.towers.get('tower-1')).toMatchObject({ firedAt: .1, facing: -1 });
  });
  it('makes an axe thrower face the tower it attacks', () => {
    const at = pointOnPath(200);
    const shot = { from: { x: at.x, y: at.y - 22 }, to: { x: at.x - 90, y: at.y }, type: 'axe' as const, life: .45 };
    const motion = play([wave({ enemies: [orc({ kind: 'thrower' })] }), wave({ enemies: [orc({ kind: 'thrower', rangedCooldown: 2 })], shots: [shot] })]);
    expect(motion.enemies.get(100)!.facing).toBe(-1);
  });
});

describe('being hit and falling', () => {
  it('flinches when health drops', () => {
    const motion = play([wave({ enemies: [orc()] }), wave({ enemies: [orc({ hp: 40 })] })]);
    expect(motion.enemies.get(100)!.hurtAt).toBeCloseTo(.1);
  });
  it('leaves a falling orc behind when it is defeated, then clears it away', () => {
    const motion = play([wave({ enemies: [orc()] }), wave({ phase: 'reward', enemies: [] })]);
    expect(motion.fallen).toHaveLength(1);
    expect(motion.fallen[0]).toMatchObject({ sprite: 'clubber', since: .1 });
    expect(advanceMotion(motion, wave({ phase: 'reward' }), .1 + FALL_SECONDS + .01).fallen).toHaveLength(0);
  });
  it('shows no fall for an orc that reaches the castle or a cleared battlefield', () => {
    expect(play([wave({ enemies: [orc({ distance: 1e6 })] }), wave()]).fallen).toHaveLength(0);
    expect(play([wave({ enemies: [orc()] }), wave({ phase: 'defeat' })]).fallen).toHaveLength(0);
    expect(play([wave({ enemies: [orc({ distance: -40 })] }), wave()]).fallen).toHaveLength(0);
  });
  it('drops a defeated soldier but not survivors sent home at the end of a wave', () => {
    expect(play([wave({ soldiers: [soldier()] }), wave()]).fallen).toMatchObject([{ sprite: 'soldier-1', position: soldierPosition(soldier(), 0) }]);
    expect(play([wave({ soldiers: [soldier()] }), wave({ phase: 'reward' })]).fallen).toHaveLength(0);
  });
  it('forgets the old battle when the region changes', () => {
    const motion = play([wave({ enemies: [orc()] }), wave(), { ...createGame(1) }]);
    expect(motion.fallen).toHaveLength(0);
    expect(motion.enemies.size).toBe(0);
  });
});

describe('animation clock', () => {
  it('stops on pause and doubles only during a wave at 2x speed', () => {
    expect(animationStep(.02, true, 'wave', 2)).toBe(0);
    expect(animationStep(.02, false, 'wave', 2)).toBeCloseTo(.04);
    expect(animationStep(.02, false, 'preparing', 2)).toBeCloseTo(.02);
  });
});

describe('building', () => {
  it('raises a new or upgraded tower, but not towers restored from a save', () => {
    const restored = play([wave({ towers: [tower()] })]);
    expect(restored.towers.get('tower-1')!.raisedAt).toBeLessThan(-1);
    const upgraded = play([wave({ towers: [tower()] }), wave({ towers: [tower({ level: 2 }), tower({ id: 'tower-2', slotId: 2 })] })]);
    expect(upgraded.towers.get('tower-1')!.raisedAt).toBeCloseTo(.1);
    expect(upgraded.towers.get('tower-2')!.raisedAt).toBeCloseTo(.1);
  });
});
