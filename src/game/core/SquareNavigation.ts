import { HEIGHT, LATHE, WIDTH } from '../config/square';

export interface MarketPoint { x: number; y: number }

const distance = (a: MarketPoint, b: MarketPoint) => Math.hypot(b.x - a.x, b.y - a.y);

/** The courthouse walk, two rows of shops and foreground hedges form a convex plaza. */
function paving({ x, y }: MarketPoint, radius: number): MarketPoint {
  const outline = [
    { x: 184 + radius, y: 781 },
    { x: 446, y: 586 + radius },
    { x: 641, y: 520 + radius },
    { x: WIDTH - 641, y: 520 + radius },
    { x: WIDTH - 446, y: 586 + radius },
    { x: WIDTH - 184 - radius, y: 781 },
    { x: WIDTH - 383, y: HEIGHT - 6 - radius },
    { x: 383, y: HEIGHT - 6 - radius }
  ];
  // Project onto the nearest violated edge so a held key slides along a diagonal curb.
  let best = Infinity, nearest = { x, y };
  let a = outline[outline.length - 1];
  for (const b of outline) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const px = x - a.x, py = y - a.y;
    if (dx * py - dy * px < -1e-8) {
      const t = Math.max(0, Math.min(1, (dx * px + dy * py) / (dx * dx + dy * dy)));
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d < best) {
        best = d;
        nearest = { x: a.x + t * dx, y: a.y + t * dy };
      }
    }
    a = b;
  }
  return nearest;
}

function stall(radius: number) {
  const halfWidth = LATHE.size / 2 - 8 + radius;
  return {
    left: LATHE.x - halfWidth, right: LATHE.x + halfWidth,
    top: LATHE.y - 170 - radius, bottom: LATHE.y + radius
  };
}

/** Return the first face crossed by a swept move. Walking along a face is legal. */
function hit(a: MarketPoint, b: MarketPoint, box: ReturnType<typeof stall>) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (!dx && (a.x <= box.left || a.x >= box.right)) return;
  if (!dy && (a.y <= box.top || a.y >= box.bottom)) return;
  const xIn = dx ? ((dx > 0 ? box.left : box.right) - a.x) / dx : -Infinity;
  const xOut = dx ? ((dx > 0 ? box.right : box.left) - a.x) / dx : Infinity;
  const yIn = dy ? ((dy > 0 ? box.top : box.bottom) - a.y) / dy : -Infinity;
  const yOut = dy ? ((dy > 0 ? box.bottom : box.top) - a.y) / dy : Infinity;
  if (Math.max(0, xIn, yIn) >= Math.min(1, xOut, yOut)) return;
  return xIn > yIn ? { x: dx > 0 ? box.left : box.right } : { y: dy > 0 ? box.top : box.bottom };
}

export class SquareNavigation {
  nearestSafe(point: MarketPoint, radius = 18): MarketPoint {
    const p = paving(point, radius);
    const { left, right, top, bottom } = stall(radius);
    if (p.x <= left || p.x >= right || p.y <= top || p.y >= bottom) return p;
    const edges = [{ x: left, y: p.y }, { x: right, y: p.y }, { x: p.x, y: top }, { x: p.x, y: bottom }];
    return edges.reduce((best, next) => distance(p, best) <= distance(p, next) ? best : next);
  }

  move(from: MarketPoint, to: MarketPoint, radius = 18): MarketPoint {
    const start = this.nearestSafe(from, radius), destination = paving(to, radius);
    const face = hit(start, destination, stall(radius));
    return face ? paving({ ...destination, ...face }, radius) : destination;
  }

  findPath(from: MarketPoint, to: MarketPoint, radius = 18): MarketPoint[] {
    const start = this.nearestSafe(from, radius), goal = this.nearestSafe(to, radius);
    const box = stall(radius);
    if (!hit(start, goal, box)) return [goal];

    // Around one rectangular stall a shortest detour needs only one or two corners.
    // Leave a little more space than the walking controller's 5 px arrival tolerance.
    const { left, right, top, bottom } = stall(radius + 6);
    const corners = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
    let shortest = Infinity, route: MarketPoint[] = [];
    for (const a of corners) {
      if (hit(start, a, box)) continue;
      for (const b of corners) {
        if ((a.x !== b.x && a.y !== b.y) || hit(b, goal, box)) continue;
        const length = distance(start, a) + distance(a, b) + distance(b, goal);
        if (length < shortest) {
          shortest = length;
          route = a === b ? [a, goal] : [a, b, goal];
        }
      }
    }
    return route;
  }
}
