import type { Soldier } from './soldiers';
import { pointOnRegionPath } from './region-geometry';

/** Where a soldier stands, so the renderer can order it by depth with orcs and towers. */
export function soldierPosition(soldier: Soldier, regionIndex: number) {
  const position = pointOnRegionPath(regionIndex, soldier.distance);
  const isSecond = soldier.id.endsWith('-1');
  return { x: position.x + (isSecond ? 10 : -10), y: position.y + (isSecond ? 6 : -3) };
}

export function drawSoldierHealth(ctx: CanvasRenderingContext2D, soldier: Soldier, regionIndex: number) {
  const position = soldierPosition(soldier, regionIndex);
  const x = Math.round(position.x); const y = Math.round(position.y);
  ctx.fillStyle = '#243743'; ctx.fillRect(x - 11, y - 50, 22, 5);
  ctx.fillStyle = '#8fce91'; ctx.fillRect(x - 10, y - 49, 20 * Math.max(0, soldier.hp / soldier.maxHp), 3);
}
