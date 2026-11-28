// Self-check for the grid model: run with `npm test`.
import assert from 'node:assert/strict';
import { BUSES, LINES, lineById, TARGET_LINE, OVERLOAD_LINE } from './grid.ts';
import { solve, loading } from './flow.ts';

const md = BUSES.filter((b) => b.kind === 'md');
const sum = (f: (b: (typeof BUSES)[0]) => number, bs = md) => bs.reduce((s, b) => s + f(b), 0);
assert.equal(+sum((b) => b.load).toFixed(1), 646.3, 'consumption');
assert.equal(+sum((b) => b.gen).toFixed(1), 315.1, 'generation');
assert.equal(+sum((b) => b.load, BUSES.filter((b) => b.kind === 'ua')).toFixed(1), 478.1, 'MD-UA export');

const base = solve(new Set());
assert.equal(+base.slack.toFixed(1), 809.3, 'MD-RO import at Isaccea');
assert.equal(base.shed, 0);
for (const l of LINES) assert.ok(loading(base.flow[l.id], l) < 1, `base overload on ${l.id}: ${loading(base.flow[l.id], l)}`);

// The attack's consequence: opening the target line overloads the neighbour.
const after = solve(new Set([TARGET_LINE]));
const ov = loading(after.flow[OVERLOAD_LINE], lineById[OVERLOAD_LINE]);
assert.ok(ov > 1.1, `neighbour should overload, got ${ov}`);
assert.equal(+after.slack.toFixed(1), 809.3, 'still balanced');

// Cascade: after the neighbour trips too, Chișinău is still fed (via 110 kV) or sheds load.
const cascade = solve(new Set([TARGET_LINE, OVERLOAD_LINE]));

const pct = (r: ReturnType<typeof solve>) => LINES.map((l) => `${l.id}:${Math.round(loading(r.flow[l.id], l) * 100)}%`).join(' ');
console.log('base   ', pct(base));
console.log('attack ', pct(after));
console.log('cascade', pct(cascade), 'shed', cascade.shed.toFixed(1));
console.log('ok');
