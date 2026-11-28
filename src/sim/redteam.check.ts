// Red team vs the physics guard, on the real DC model. Run: node --experimental-strip-types src/sim/redteam.check.ts
// Each attack is what a stronger attacker would try after the previous round's fix (REDTEAM.md).
import assert from 'node:assert/strict';
import { LINES, BUSES, lineById, TARGET_LINE, OVERLOAD_LINE, type BusId } from './grid.ts';
import { solve } from './flow.ts';
import { guardV0, guardV1, mayOpen, passed, PROTECTED, type Snapshot, type Reading } from './guard.ts';

const B = TARGET_LINE, C = OVERLOAD_LINE;
const truth = solve(new Set()).flow;
const fakeTopo = solve(new Set([B])).flow; // what the network would look like if line B really were open
const realB = truth[B];
const X = Object.fromEntries(LINES.map((l) => [l.id, l.x])) as Record<string, number>;

const r = (v: number, signed = true): Reading => ({ v, signed });
// the honest snapshot: protected lines signed, two-ended, with PMUs at both ends of line B
function honest(): Snapshot {
  return {
    flow: Object.fromEntries(LINES.map((l) => [l.id, r(truth[l.id], PROTECTED.includes(l.id))])),
    flowFar: Object.fromEntries(PROTECTED.map((id) => [id, r(truth[id])])),
    open: Object.fromEntries(LINES.map((l) => [l.id, r(0, PROTECTED.includes(l.id))])),
    load: { CHI: r(BUSES.find((b) => b.id === 'CHI')!.load, false) },
    pmu: { [B]: r(realB) },
    pmuAngle: { [B]: r(realB * X[B]) },
  };
}
const forgeTopology = (s: Snapshot, signedIds: string[] = []) => {
  for (const l of LINES) s.flow[l.id] = r(fakeTopo[l.id], signedIds.includes(l.id) || (!PROTECTED.includes(l.id)));
  for (const l of LINES) if (!PROTECTED.includes(l.id)) s.flow[l.id].signed = false;
  s.open[B] = r(1, signedIds.includes(B));
};

const attacks: { id: string; who: string; build: () => Snapshot; v0: boolean; v1: boolean }[] = [
  {
    id: 'A1', who: 'Demo attack: meters hide 369 MW in Chișinău, line B telemetry forced to 0',
    build: () => { const s = honest(); s.flow[B] = r(0, false); s.load.CHI = r(300 - Math.round(realB), false); return s; },
    v0: false, v1: false,
  },
  {
    id: 'A2', who: 'Consistent false data (Liu et al. 2009): every flow + breaker B forged to a coherent "B open" picture',
    build: () => { const s = honest(); forgeTopology(s); return s; },
    v0: false, v1: false,
  },
  {
    id: 'A3', who: 'A2 + the PMU on line B forged to 0 MW',
    build: () => { const s = honest(); forgeTopology(s); s.pmu[B] = r(0, false); s.pmuAngle![B] = r(0, false); return s; },
    v0: true, v1: false,
  },
  {
    id: 'A4', who: 'A3 + physical tamper at Vulcănești: its RTU key signs line B (C still from CERS)',
    build: () => { const s = honest(); forgeTopology(s, [B]); s.pmu[B] = r(0); s.pmuAngle![B] = r(0); return s; },
    v0: true, v1: false,
  },
  {
    id: 'A5', who: 'A4 + tamper at CERS too: lines B and C both signed by their near-end substations',
    build: () => { const s = honest(); forgeTopology(s, [B, C]); s.pmu[B] = r(0); s.pmuAngle![B] = r(0); return s; },
    v0: true, v1: false,
  },
  {
    id: 'A6', who: 'Insider level: Vulcănești + CERS + Chișinău substations and both PMUs on B owned',
    build: () => {
      const s = honest(); forgeTopology(s, [B, C]);
      s.flowFar = { [B]: r(fakeTopo[B]), [C]: r(fakeTopo[C]) };
      s.pmu[B] = r(0); s.pmuAngle![B] = r(0); return s;
    },
    v0: true, v1: true,
  },
  {
    id: 'A7', who: 'Meters only, slow drift: Chișinău reported 40 MW low, no line touched',
    build: () => {
      const s = honest(); s.load.CHI = r(260, false);
      // the flows stay true, so the model check sees a 40 MW mismatch only if it trusts the meters; v0 uses them
      return s;
    },
    v0: false, v1: false,
  },
];

const rows: string[] = [];
for (const a of attacks) {
  const s = a.build();
  const v0 = guardV0(s), v1 = guardV1(s, B, X);
  const fooled0 = passed(v0), fooled1 = passed(v1);
  const caught = (v: ReturnType<typeof guardV0>) => v.filter((c) => !c.ok).map((c) => c.check).join(', ') || '—';
  rows.push(`| ${a.id} | ${a.who} | ${fooled0 ? '**fooled**' : 'caught: ' + caught(v0)} | ${fooled1 ? '**fooled**' : 'caught: ' + caught(v1)} | ${mayOpen(s) ? 'would open B' : 'refuses'} |`);
  if (fooled0 !== a.v0 || fooled1 !== a.v1) console.error(a.id, JSON.stringify(v0), JSON.stringify(v1));
  assert.equal(fooled0, a.v0, `${a.id} v0`);
  assert.equal(fooled1, a.v1, `${a.id} v1`);
}
// sanity: the honest snapshot passes both guards and the switching rule refuses to open a live line
assert.ok(passed(guardV0(honest())) && passed(guardV1(honest(), B, X)) && !mayOpen(honest()), 'honest snapshot');
// A7's harm: no line is switched, so the error stays a 40 MW forecast/billing error
assert.ok(!mayOpen(attacks[6].build()));

console.log('| # | Attack | Guard v0 (demo) | Guard v1 (hardened) | Switching rule |');
console.log('|---|---|---|---|---|');
console.log(rows.join('\n'));
console.log(`\nline B real flow ${realB.toFixed(0)} MW; C after a fake B-open ${Math.abs(solve(new Set([B])).flow[C]).toFixed(0)}/${lineById[C].limit} MW`);
void ({} as BusId);
