export interface TargetLabel { id: number; x: number; y: number; width: number; locked: boolean; threat?: number }
export interface PlacedTarget extends TargetLabel { anchorX: number; anchorY: number }

/** Keep the locked target and nearest threats readable. If a very small arena
 * is full, distant targets remain in the text alternative until space opens. */
export function layoutTargets(targets: readonly TargetLabel[], width: number, height: number): PlacedTarget[] {
  const placed: PlacedTarget[] = [], margin = 8, halfHeight = 21, gap = 6;
  const priority = [...targets].sort((a, b) => Number(b.locked) - Number(a.locked) || (b.threat ?? b.y) - (a.threat ?? a.y) || a.id - b.id);
  for (const target of priority) {
    const boxWidth = Math.min(target.width, Math.max(1, width - margin * 2));
    const minX = margin + boxWidth / 2, maxX = width - minX, minY = margin + halfHeight, maxY = height - minY;
    if (maxY < minY) continue;
    const initialX = Math.max(minX, Math.min(maxX, target.x)), initialY = Math.max(minY, Math.min(maxY, target.y));
    if (!placed.some(other => Math.abs(other.x - initialX) < (other.width + boxWidth) / 2 + gap && Math.abs(other.y - initialY) < halfHeight * 2 + gap)) {
      placed.push({ ...target, width: boxWidth, x: initialX, y: initialY, anchorX: target.x, anchorY: target.y }); continue;
    }
    const xs = [initialX], ys = [initialY];
    for (let x = minX; x <= maxX; x += 16) xs.push(x); xs.push(maxX);
    for (let y = minY; y <= maxY; y += halfHeight * 2 + gap) ys.push(y); ys.push(maxY);
    let best: { x: number; y: number; cost: number } | undefined;
    for (const y of ys) for (const x of xs) {
      const cost = (x - initialX) ** 2 + (y - initialY) ** 2 * 2;
      if (best && cost >= best.cost) continue;
      if (placed.some(other => Math.abs(other.x - x) < (other.width + boxWidth) / 2 + gap && Math.abs(other.y - y) < halfHeight * 2 + gap)) continue;
      best = { x, y, cost };
    }
    if (best) placed.push({ ...target, width: boxWidth, x: best.x, y: best.y, anchorX: target.x, anchorY: target.y });
  }
  return placed;
}
