import { nearRegionPath, pathForRegion, pathLengthForRegion, pointOnRegionPath } from './region-geometry';
import { byDepth } from './scenery';

type Context = CanvasRenderingContext2D;
interface RoadPalette { rim: string; wall: string; mortar: string; shade: string; floor: string; light: string; stone: string; stoneTop: string; stoneSide: string }

const PALETTES: readonly RoadPalette[] = [
  { rim: '#3f4a24', wall: '#7b7461', mortar: '#4a4438', shade: '#7a5a38', floor: '#a9814f', light: '#c19a63', stone: '#38352c', stoneTop: '#b3ab93', stoneSide: '#7f7865' },
  { rim: '#26331c', wall: '#5f6152', mortar: '#34372c', shade: '#4d4029', floor: '#7b6641', light: '#927b50', stone: '#262a20', stoneTop: '#8c947b', stoneSide: '#5c6350' },
  { rim: '#6b3515', wall: '#a75f33', mortar: '#67331a', shade: '#a8713e', floor: '#d6a566', light: '#e7bf82', stone: '#562a14', stoneTop: '#dd9155', stoneSide: '#a65a2e' },
  { rim: '#5c7186', wall: '#7c8fa1', mortar: '#4a5a6b', shade: '#8199ad', floor: '#b3c5d2', light: '#cfdde5', stone: '#45566a', stoneTop: '#eef5f9', stoneSide: '#8b9dae' },
  { rim: '#303628', wall: '#686b60', mortar: '#3b3e36', shade: '#5a584a', floor: '#8b8874', light: '#a5a28b', stone: '#2c2f28', stoneTop: '#b0b3a2', stoneSide: '#72766a' },
];
const ROAD_WIDTH = 50;
const WALL_DEPTH = 14;
// The castle covers the last stretch, so the cut stops beneath its gatehouse.
const ROAD_END_X = 1040;
const LIP_OFFSET = 27;
const PIXEL = 2;

const random = (seed: number) => { const value = Math.sin(seed * 91.7 + 47.3) * 24634.6345; return value - Math.floor(value); };

function strokePath(ctx: Context, regionIndex: number, color: string, width: number, dx = 0, dy = 0) {
  ctx.beginPath();
  pathForRegion(regionIndex).forEach((point, index) => index ? ctx.lineTo(point.x + dx, point.y + dy) : ctx.moveTo(point.x + dx, point.y + dy));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

function drawWallStones(ctx: Context, palette: RoadPalette, width: number, height: number) {
  ctx.fillStyle = palette.mortar;
  for (let row = 0; row * 6 < height; row += 1) {
    ctx.fillRect(0, row * 6, width, 1.5);
    for (let x = row % 2 * 7; x < width; x += 14) ctx.fillRect(x, row * 6, 1.5, 6);
  }
}

function drawFloorDetail(ctx: Context, palette: RoadPalette, regionIndex: number) {
  const spacing = 1.6; const count = pathLengthForRegion(regionIndex) / spacing;
  for (let i = 0; i < count; i += 1) {
    const point = pointOnRegionPath(regionIndex, i * spacing);
    const x = point.x + (random(i) - .5) * 40; const y = point.y + WALL_DEPTH / 2 + (random(i + 900) - .5) * 36;
    ctx.fillStyle = i % 23 === 0 ? palette.stoneSide : i % 2 ? palette.shade + '70' : palette.light + 'b0';
    ctx.fillRect(Math.round(x / PIXEL) * PIXEL, Math.round(y / PIXEL) * PIXEL, PIXEL * (1 + Math.floor(random(i + 40) * 3)), PIXEL);
  }
}

function lipStones(regionIndex: number) {
  const path = pathForRegion(regionIndex);
  return path.slice(1).flatMap((end, index) => {
    const start = path[index]; const length = Math.hypot(end.x - start.x, end.y - start.y);
    const nx = -(end.y - start.y) / length; const ny = (end.x - start.x) / length;
    return [1, -1].flatMap(side => Array.from({ length: Math.floor(length / 11) }, (_, step) => {
      const seed = index * 700 + step * 3 + (side + 1) * 90;
      const along = (step + .5) * 11 / length;
      return { x: start.x + (end.x - start.x) * along + nx * side * LIP_OFFSET + random(seed) * 3,
        y: start.y + (end.y - start.y) * along + ny * side * LIP_OFFSET + random(seed + 1) * 3,
        size: 8 + Math.round(random(seed + 2) * 4) };
    }));
  }).filter(stone => !nearRegionPath(regionIndex, stone.x, stone.y, LIP_OFFSET - 3));
}

function drawLipStone(ctx: Context, palette: RoadPalette, x: number, y: number, size: number) {
  const left = Math.round(x - size / 2); const top = Math.round(y - 5);
  ctx.fillStyle = palette.stone; ctx.fillRect(left - 1, top - 1, size + 2, 12);
  ctx.fillStyle = palette.stoneSide; ctx.fillRect(left, top + 5, size, 5);
  ctx.fillStyle = palette.stoneTop; ctx.fillRect(left, top, size, 5);
}

/** A road cut below ground level: lit floor, a visible far wall and a raised stone lip. */
export function drawRoad(target: Context, regionIndex: number, width: number, height: number) {
  const palette = PALETTES[regionIndex] ?? PALETTES[0];
  const layer = document.createElement('canvas');
  layer.width = width / PIXEL; layer.height = height / PIXEL;
  const ctx = layer.getContext('2d')!;
  ctx.scale(1 / PIXEL, 1 / PIXEL); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokePath(ctx, regionIndex, palette.wall, ROAD_WIDTH);
  // Everything below stays inside the cut, which hides the near wall as real depth would.
  ctx.globalCompositeOperation = 'source-atop';
  drawWallStones(ctx, palette, width, height);
  strokePath(ctx, regionIndex, palette.shade, ROAD_WIDTH, 0, WALL_DEPTH);
  strokePath(ctx, regionIndex, palette.floor, ROAD_WIDTH, 5, WALL_DEPTH + 7);
  strokePath(ctx, regionIndex, palette.light, 16, 2, WALL_DEPTH / 2);
  drawFloorDetail(ctx, palette, regionIndex);
  ctx.globalCompositeOperation = 'destination-over';
  strokePath(ctx, regionIndex, palette.rim, ROAD_WIDTH + 8);
  ctx.globalCompositeOperation = 'source-over';
  for (const stone of byDepth(lipStones(regionIndex))) drawLipStone(ctx, palette, stone.x, stone.y, stone.size);
  ctx.clearRect(ROAD_END_X, 0, width - ROAD_END_X, height);
  target.save(); target.imageSmoothingEnabled = false; target.drawImage(layer, 0, 0, width, height); target.restore();
}
