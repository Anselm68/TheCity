// Grid A* (8-neighbourhood, no corner cutting). cost(i) = Infinity means blocked.

export function astar(
  w: number, h: number,
  cost: (i: number) => number,
  start: number, goal: number,
  minCost = 1,
): number[] | null {
  if (start === goal) return [start];
  if (!isFinite(cost(goal))) return null;
  const n = w * h;
  const g = new Float64Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const gx = goal % w, gy = (goal / w) | 0;
  const heur = (i: number) => {
    const dx = Math.abs((i % w) - gx), dy = Math.abs(((i / w) | 0) - gy);
    return minCost * (Math.max(dx, dy) + 0.4142 * Math.min(dx, dy));
  };
  // binary heap of [f, i]
  const heapF: number[] = [], heapI: number[] = [];
  const push = (f: number, i: number) => {
    let k = heapF.length; heapF.push(f); heapI.push(i);
    while (k > 0) { const p = (k - 1) >> 1; if (heapF[p]! <= f) break;
      heapF[k] = heapF[p]!; heapI[k] = heapI[p]!; k = p; }
    heapF[k] = f; heapI[k] = i;
  };
  const pop = (): number => {
    const top = heapI[0]!; const lf = heapF.pop()!, li = heapI.pop()!;
    if (heapF.length) {
      let k = 0; const len = heapF.length;
      while (true) { let c = 2 * k + 1; if (c >= len) break;
        if (c + 1 < len && heapF[c + 1]! < heapF[c]!) c++;
        if (heapF[c]! >= lf) break;
        heapF[k] = heapF[c]!; heapI[k] = heapI[c]!; k = c; }
      heapF[k] = lf; heapI[k] = li;
    }
    return top;
  };
  g[start] = 0; push(heur(start), start);
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
  while (heapF.length) {
    const cur = pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % w, cy = (cur / w) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d]!, ny = cy + DY[d]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (closed[ni]) continue;
      const c = cost(ni);
      if (!isFinite(c)) continue;
      let step = c;
      if (d >= 4) {
        if (!isFinite(cost(cy * w + nx)) || !isFinite(cost(ny * w + cx))) continue; // no corner cutting
        step *= 1.4142;
      }
      const ng = g[cur]! + step;
      if (ng < g[ni]!) { g[ni] = ng; came[ni] = cur; push(ng + heur(ni), ni); }
    }
  }
  if (came[goal] === -1) return null;
  const path: number[] = [];
  for (let i = goal; i !== -1; i = came[i]!) { path.push(i); if (i === start) break; }
  path.reverse();
  return path[0] === start ? path : null;
}
