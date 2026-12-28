import { loadTerrainArt } from './terrain-art';
import { drawFallen, drawOrc, drawSoldier, prepareCharacters, type CharacterArt } from './character-art';
import { advanceMotion, createMotion } from './motion';
import { drawSoldierHealth, soldierPosition } from './soldier-art';
import { drawCastle, drawTower, drawTowerShadow, prepareStructures } from './tower-art';
import { drawRoad } from './road-art';
import { byDepth, sceneryForRegion } from './scenery';
import { drawTowerShot } from './shot-art';
import { loadSpriteArt, type SpriteArt } from './sprite-art';
import { drawStanding, drawStandingShadow } from './sprite-draw';
import { loadOrcArt, type OrcArt } from './orc-art';
import { drawFrostBurst } from './frost-nova-art';
import { drawCastleHealth, drawDamageEffects, drawHealthBar, drawThrownAxe } from './structure-art';
import { SLOTS, TOWER_TYPES, pointOnPath, type GameState, type TowerType } from './game';

export const MAP_WIDTH = 1100;
export const MAP_HEIGHT = 600;
type Context = CanvasRenderingContext2D;
// Shallower than every road's last stretch, so arriving orcs always stay in front of the gate.
const CASTLE = { x: 1036, baseY: 440, depth: 395 } as const;
const random = (seed: number) => { const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return value - Math.floor(value); };
function ellipse(ctx: Context, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}
function background(ctx: Context, regionIndex: number, terrain: HTMLImageElement | undefined, sprites: SpriteArt | null) {
  ctx.fillStyle = '#a6b48b'; ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  if (terrain) { ctx.imageSmoothingEnabled = false; ctx.drawImage(terrain, 0, 0, MAP_WIDTH, MAP_HEIGHT); }
  drawRoad(ctx, regionIndex, MAP_WIDTH, MAP_HEIGHT);
  if (!sprites) return;
  const props = sceneryForRegion(regionIndex);
  for (const prop of props) drawStandingShadow(ctx, sprites[prop.sprite], prop.x, prop.y);
  for (const prop of props) drawStanding(ctx, sprites[prop.sprite], prop.x, prop.y);
}
function drawPad(ctx: Context, x: number, y: number, sprites: SpriteArt) {
  drawStanding(ctx, sprites.pad, x, y + 19);
  ctx.fillStyle = '#2f3b26'; ctx.fillRect(x - 9, y - 3, 18, 7); ctx.fillRect(x - 3, y - 8, 7, 17);
  ctx.fillStyle = '#f7e39a'; ctx.fillRect(x - 7, y - 1, 14, 3); ctx.fillRect(x - 1, y - 6, 3, 13);
}
/** Frost marks and health around an orc; the orc itself is drawn by character-art. */
function drawOrcStatus(ctx: Context, enemy: GameState['enemies'][number], regionIndex: number) {
  const position = pointOnPath(enemy.distance, regionIndex);
  const height = enemy.kind === 'chieftain' ? 82 : enemy.kind === 'clubber' ? 60 : 66; const width = height * .72;
  ctx.save(); ctx.translate(Math.round(position.x), Math.round(position.y));
  if (enemy.slow > 0) {
    ctx.strokeStyle = '#b7f6ee'; ctx.lineWidth = 2;
    ctx.strokeRect(-width * .25, 3, width * .5, 6);
  }
  if ((enemy.frostNovaTime ?? 0) > 0) {
    ctx.fillStyle = '#d4f9ff';
    for (const x of [-width * .35, width * .35]) {
      ctx.fillRect(Math.round(x) - 2, -height / 2, 5, 5);
      ctx.fillRect(Math.round(x) - 2, -height / 2 - 4, 2, 13);
    }
  }
  if (enemy.hp < enemy.maxHp) {
    const barWidth = enemy.kind === 'chieftain' ? 40 : 30;
    ctx.fillStyle = '#23382de0'; ctx.fillRect(-barWidth / 2 - 1, -height - 3, barWidth + 2, 6);
    ctx.fillStyle = '#dbe891'; ctx.fillRect(-barWidth / 2, -height - 2, barWidth * Math.max(0, enemy.hp / enemy.maxHp), 4);
  }
  ctx.restore();
}
export class GameRenderer {
  private ctx: Context;
  private backgroundCanvas: HTMLCanvasElement;
  private lastRegion = -1;
  private width = 0;
  private orcArt: OrcArt | null = null;
  private sprites: SpriteArt | null = null;
  private terrainArt: HTMLImageElement[] = [];
  private motion = createMotion();
  artworkError = 'Battlefield artwork could not load. Reload to try again.';
  artworkStatus: 'loading' | 'ready' | 'error' = 'loading';
  readonly ready: Promise<void>;
  constructor(private canvas: HTMLCanvasElement) {
    this.canvas.dataset.artwork = 'loading';
    this.ready = Promise.all([loadOrcArt(), loadTerrainArt(), loadSpriteArt()]).then(([orcs, terrain, sprites]) => {
      prepareCharacters({ orcs, sprites }); prepareStructures(sprites);
      this.orcArt = orcs; this.sprites = sprites; this.terrainArt = terrain; this.lastRegion = -1;
      this.artworkStatus = 'ready'; this.canvas.dataset.artwork = 'ready';
    }).catch((error: unknown) => {
      this.artworkStatus = 'error'; this.canvas.dataset.artwork = 'error';
      this.artworkError = error instanceof Error ? error.message : this.artworkError;
      throw error;
    });
    this.ctx = canvas.getContext('2d')!;
    this.backgroundCanvas = document.createElement('canvas');
    this.backgroundCanvas.width = MAP_WIDTH; this.backgroundCanvas.height = MAP_HEIGHT;
  }
  /** `time` is the animation clock in seconds; it stands still while the game is paused. */
  draw(state: GameState, selectedSlot: number | null, selectedType: TowerType, time: number) {
    this.motion = advanceMotion(this.motion, state, time);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.round(this.canvas.clientWidth * dpr);
    if (this.width !== width) { this.width = width; this.canvas.width = width; this.canvas.height = Math.round(width * MAP_HEIGHT / MAP_WIDTH); }
    const ctx = this.ctx; ctx.setTransform(this.canvas.width / MAP_WIDTH, 0, 0, this.canvas.height / MAP_HEIGHT, 0, 0);
    if (this.lastRegion !== state.regionIndex) { background(this.backgroundCanvas.getContext('2d')!, state.regionIndex, this.terrainArt[state.regionIndex], this.sprites); this.lastRegion = state.regionIndex; }
    ctx.drawImage(this.backgroundCanvas, 0, 0);
    if (selectedSlot !== null) this.drawRange(state, selectedSlot, selectedType);
    if (this.orcArt && this.sprites) this.drawActors(state, { orcs: this.orcArt, sprites: this.sprites }, time);
    for (const tower of state.towers) {
      const slot = SLOTS.find(candidate => candidate.id === tower.slotId);
      if (slot) drawHealthBar(ctx, slot.x - 23, slot.y - 98, 46, tower.hp, tower.maxHp);
    }
    // Shots stop ageing when a wave ends, so the last one would otherwise hang in the air.
    for (const shot of state.phase === 'wave' ? state.shots : []) {
      if (shot.type === 'axe') drawThrownAxe(ctx, shot); else drawTowerShot(ctx, shot, shot.to.x < shot.from.x ? -1 : 1);
    }
    for (const burst of state.frostBursts) drawFrostBurst(ctx, burst);
    drawCastleHealth(ctx, state);
    drawDamageEffects(ctx, state.damageEvents);
    if (state.freezeTime > 0) { ctx.fillStyle = '#b8eff222'; ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT); }
    // Drifting flecks of light, subtle enough to leave the defenses in focus.
    for (let i = 0; i < 8; i += 1) { const x = (random(i + 600) * 1100 + time * 5) % 1100; const y = random(i + 700) * 600 + Math.sin(time * .4 + i) * 12; ellipse(ctx, x, y, 1.5, 1.5, '#fff7d77a'); }
  }
  private drawRange(state: GameState, slotId: number, selectedType: TowerType) {
    const slot = SLOTS.find(candidate => candidate.id === slotId);
    if (!slot) return;
    const tower = state.towers.find(candidate => candidate.slotId === slotId); const ctx = this.ctx;
    const range = TOWER_TYPES[tower?.type || selectedType].range + ((tower?.level || 1) - 1) * 15;
    ellipse(ctx, slot.x, slot.y, range, range, '#f8f4ca20');
    ctx.strokeStyle = '#fff8d1aa'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
  /** Everything upright shares one depth order, so nearer objects overlap farther ones. */
  private drawActors(state: GameState, art: CharacterArt, time: number) {
    const { ctx, motion } = this; const { sprites } = art; const region = state.regionIndex;
    const pads = SLOTS.filter(slot => !state.towers.some(tower => tower.slotId === slot.id));
    for (const slot of pads) drawPad(ctx, slot.x, slot.y, sprites);
    const towers = state.towers.flatMap(tower => {
      const slot = SLOTS.find(candidate => candidate.id === tower.slotId); const pose = motion.towers.get(tower.id);
      return slot ? [{ y: slot.y,
        shadow: () => drawTowerShadow(ctx, slot.x, slot.y, tower, sprites, pose, time),
        draw: () => drawTower(ctx, slot.x, slot.y, tower, sprites, pose, time) }] : [];
    });
    const enemies = state.enemies.filter(enemy => enemy.distance >= 0).map(enemy => {
      const { x, y } = pointOnPath(enemy.distance, region); const pose = motion.enemies.get(enemy.id);
      return { y,
        shadow: () => { drawOrc(ctx, enemy, region, pose, art, time, true); ellipse(ctx, x, y + 6, 13, 5, '#14251c66'); },
        draw: () => { drawOrc(ctx, enemy, region, pose, art, time, false); drawOrcStatus(ctx, enemy, region); } };
    });
    const soldiers = state.soldiers.map(soldier => {
      const pose = motion.soldiers.get(soldier.id);
      return { y: soldierPosition(soldier, region).y,
        shadow: () => drawSoldier(ctx, soldier, region, pose, art, time, true),
        draw: () => { drawSoldier(ctx, soldier, region, pose, art, time, false); drawSoldierHealth(ctx, soldier, region); } };
    });
    // The fallen lie flat, so anyone still standing at the same spot is drawn over them.
    const fallen = motion.fallen.map(body => ({ y: body.position.y - 1,
      shadow: () => drawFallen(ctx, body, art, time, true), draw: () => drawFallen(ctx, body, art, time, false) }));
    const castle = { y: CASTLE.depth, shadow: () => drawStandingShadow(ctx, sprites.castle, CASTLE.x, CASTLE.baseY),
      draw: () => drawCastle(ctx, sprites.castle, CASTLE.x, CASTLE.baseY, time) };
    const actors = byDepth([castle, ...towers, ...fallen, ...enemies, ...soldiers]);
    // All shadows lie on the ground, so they go down before anything that stands on it.
    for (const actor of actors) actor.shadow();
    for (const actor of actors) actor.draw();
  }
  drawTowerPreview(canvas: HTMLCanvasElement, type: TowerType) {
    if (!this.sprites) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawTower(ctx, 56, 88, { type, level: 1, cooldown: 0 }, this.sprites, undefined, 0, .95);
  }
  getSlot(clientX: number, clientY: number): number | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width * MAP_WIDTH; const y = (clientY - rect.top) / rect.height * MAP_HEIGHT;
    return SLOTS.find(slot => Math.hypot(slot.x - x, slot.y - y) < 37)?.id ?? null;
  }
}
