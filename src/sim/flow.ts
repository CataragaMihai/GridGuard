import { BUSES, LINES, SLACK, type BusId, type Line } from './grid.ts';

export interface FlowResult {
  flow: Record<string, number>; // MW, positive a -> b
  slack: number; // MW imported at the slack (Isaccea)
  served: Record<BusId, number>; // fraction of each bus's load still supplied (0..1)
  shed: number; // MW of load lost in islands without enough generation
}

// DC power flow over the lines that are in service. Islands without the slack
// balance locally: if their generation can't cover their load, the deficit is shed.
export function solve(outOfService: Set<string>, loadScale: Partial<Record<BusId, number>> = {}): FlowResult {
  const lines = LINES.filter((l) => !outOfService.has(l.id));
  const ids = BUSES.map((b) => b.id);
  const adj = new Map<BusId, Line[]>(ids.map((id) => [id, []]));
  for (const l of lines) { adj.get(l.a)!.push(l); adj.get(l.b)!.push(l); }

  // connected components
  const comp = new Map<BusId, number>();
  let n = 0;
  for (const id of ids) {
    if (comp.has(id)) continue;
    const stack = [id];
    comp.set(id, n);
    while (stack.length) {
      const u = stack.pop()!;
      for (const l of adj.get(u)!) {
        const v = l.a === u ? l.b : l.a;
        if (!comp.has(v)) { comp.set(v, n); stack.push(v); }
      }
    }
    n++;
  }

  const served = Object.fromEntries(ids.map((id) => [id, 1])) as Record<BusId, number>;
  const inj = new Map<BusId, number>();
  let shed = 0;
  const slackComp = comp.get(SLACK)!;
  for (let c = 0; c < n; c++) {
    const members = BUSES.filter((b) => comp.get(b.id) === c);
    const load = members.reduce((s, b) => s + b.load * (loadScale[b.id] ?? 1), 0);
    const gen = members.reduce((s, b) => s + b.gen, 0);
    // island without the external grid: shed load down to local generation
    const k = c === slackComp || load <= gen ? 1 : gen / load;
    if (k < 1) shed += load - gen;
    for (const b of members) {
      served[b.id] = k;
      inj.set(b.id, b.gen - b.load * (loadScale[b.id] ?? 1) * k);
    }
    if (c !== slackComp && load < gen) {
      // surplus island: curtail generation proportionally so it balances
      const r = load / gen;
      for (const b of members) inj.set(b.id, b.gen * r - b.load * (loadScale[b.id] ?? 1));
    }
  }

  // reference bus per component: slack for its own, first member otherwise
  const refs = new Set<BusId>();
  for (let c = 0; c < n; c++) refs.add(c === slackComp ? SLACK : ids.find((id) => comp.get(id) === c)!);
  const unknown = ids.filter((id) => !refs.has(id));
  const idx = new Map(unknown.map((id, i) => [id, i]));
  const m = unknown.length;
  const B = Array.from({ length: m }, () => new Array(m + 1).fill(0));
  for (const l of lines) {
    const y = 1 / l.x;
    const i = idx.get(l.a), j = idx.get(l.b);
    if (i !== undefined) B[i][i] += y;
    if (j !== undefined) B[j][j] += y;
    if (i !== undefined && j !== undefined) { B[i][j] -= y; B[j][i] -= y; }
  }
  unknown.forEach((id, i) => (B[i][m] = inj.get(id)!));
  // Gaussian elimination with partial pivoting
  for (let col = 0; col < m; col++) {
    let p = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(B[r][col]) > Math.abs(B[p][col])) p = r;
    [B[col], B[p]] = [B[p], B[col]];
    for (let r = 0; r < m; r++) {
      if (r === col || B[col][col] === 0) continue;
      const f = B[r][col] / B[col][col];
      for (let k = col; k <= m; k++) B[r][k] -= f * B[col][k];
    }
  }
  const theta = new Map<BusId, number>(ids.map((id) => [id, 0]));
  unknown.forEach((id, i) => theta.set(id, B[i][m] / B[i][i]));

  const flow: Record<string, number> = {};
  for (const l of LINES) flow[l.id] = outOfService.has(l.id) ? 0 : (theta.get(l.a)! - theta.get(l.b)!) / l.x;
  const slack = -[...inj.entries()].filter(([id]) => id !== SLACK && comp.get(id) === slackComp).reduce((s, [, v]) => s + v, 0);
  return { flow, slack, served, shed };
}

export const loading = (flowMw: number, l: Line) => Math.abs(flowMw) / l.limit;
