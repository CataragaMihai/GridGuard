// Moldova transmission model, calibrated to Moldelectrica's "Starea sistemului energetic" snapshot (01:00:10):
// consumption 646.3 MW, generation 315.1 MW, MD-RO 809.3 MW, MD-UA -478.1 MW, 50.03 Hz.
// Positions are real lon/lat; loads/generation per bus are a plausible split of the published totals.

export type BusId =
  | 'ISA' | 'VLC' | 'CERS' | 'CHI' | 'STR' | 'BAL' | 'RIB' | 'DUB' | 'COS'
  | 'DNS' | 'PODN' | 'PODS' | 'ART' | 'USA' | 'RAZ' | 'NOD';

export interface Bus {
  id: BusId;
  name: string;
  lon: number;
  lat: number;
  kind: 'md' | 'ro' | 'ua';
  load: number; // MW
  gen: number; // MW
  genLabel?: string;
}

export interface Line {
  id: string;
  a: BusId;
  b: BusId;
  kv: 400 | 330 | 110;
  x: number; // reactance, relative units
  limit: number; // thermal limit, MW
}

export const SLACK: BusId = 'ISA';

export const BUSES: Bus[] = [
  { id: 'ISA', name: 'Isaccea', lon: 28.46, lat: 45.27, kind: 'ro', load: 0, gen: 0 },
  { id: 'VLC', name: 'Vulcănești', lon: 28.4, lat: 45.68, kind: 'md', load: 30, gen: 12.4, genLabel: 'Eolian' },
  { id: 'CERS', name: 'CERS Moldovenească', lon: 29.92, lat: 46.62, kind: 'md', load: 90, gen: 115.6, genLabel: 'CERS' },
  { id: 'CHI', name: 'Chișinău', lon: 28.86, lat: 47.01, kind: 'md', load: 300, gen: 153.8, genLabel: 'CET-2' },
  { id: 'STR', name: 'Strășeni', lon: 28.61, lat: 47.14, kind: 'md', load: 45, gen: 3.8 },
  { id: 'BAL', name: 'Bălți', lon: 27.93, lat: 47.76, kind: 'md', load: 80, gen: 24.2, genLabel: 'CET Nord' },
  { id: 'RIB', name: 'Rîbnița', lon: 29.0, lat: 47.77, kind: 'md', load: 35, gen: 0 },
  { id: 'DUB', name: 'Dubăsari', lon: 29.17, lat: 47.27, kind: 'md', load: 35, gen: 5.3, genLabel: 'CHE Dubăsari' },
  { id: 'COS', name: 'Costești', lon: 27.25, lat: 47.86, kind: 'md', load: 31.3, gen: 0, genLabel: 'CHE Costești' },
  // Ukrainian boundary nodes: their (negative) injections sum to the published MD-UA flow, -478.1 MW.
  { id: 'DNS', name: 'Dnestrovsk', lon: 27.55, lat: 48.62, kind: 'ua', load: 28.1, gen: 0 },
  { id: 'PODN', name: 'Podolskaia', lon: 29.72, lat: 47.74, kind: 'ua', load: 30, gen: 0 },
  { id: 'PODS', name: 'Podolskaia', lon: 30.42, lat: 47.18, kind: 'ua', load: 40, gen: 0 },
  { id: 'RAZ', name: 'Razdelnaia', lon: 30.1, lat: 46.86, kind: 'ua', load: 90, gen: 0 },
  { id: 'USA', name: 'Usatovo', lon: 30.6, lat: 46.52, kind: 'ua', load: 110, gen: 0 },
  { id: 'NOD', name: 'Novoodesskaia', lon: 30.75, lat: 46.66, kind: 'ua', load: 60, gen: 0 },
  { id: 'ART', name: 'Artîz', lon: 29.43, lat: 45.99, kind: 'ua', load: 120, gen: 0 },
];

// Reactance ~ km / kV^2 (relative). Limits are illustrative seasonal ratings.
const L = (a: BusId, b: BusId, kv: Line['kv'], km: number, limit: number): Line =>
  ({ id: `${a}-${b}`, a, b, kv, x: km / (kv * kv) * 1e4, limit });

export const LINES: Line[] = [
  L('ISA', 'VLC', 400, 55, 1200),
  L('VLC', 'CERS', 400, 160, 1000),
  L('VLC', 'CHI', 400, 160, 1000), // the new Vulcănești–Chișinău line (energized 2025)
  L('CERS', 'CHI', 330, 110, 210),
  L('CHI', 'STR', 330, 25, 600),
  L('STR', 'BAL', 330, 110, 600),
  L('BAL', 'DNS', 330, 120, 600),
  L('RIB', 'PODN', 330, 60, 600),
  L('CERS', 'ART', 330, 60, 600),
  L('CERS', 'USA', 330, 70, 600),
  L('CERS', 'RAZ', 330, 40, 600),
  L('CERS', 'NOD', 330, 75, 600),
  L('CERS', 'PODS', 330, 80, 600),
  L('VLC', 'CHI', 110, 150, 90), // southern 110 kV corridor (Comrat, Cimișlia)
  L('CHI', 'DUB', 110, 40, 120),
  L('DUB', 'RIB', 110, 55, 120),
  L('BAL', 'RIB', 110, 95, 100),
  L('BAL', 'COS', 110, 60, 120),
  L('STR', 'COS', 110, 150, 80),
  L('DUB', 'CERS', 110, 75, 100),
].map((l, i, all) => (all.findIndex((m) => m.id === l.id) === i ? l : { ...l, id: `${l.id}-${l.kv}` }));

export const busById = Object.fromEntries(BUSES.map((b) => [b.id, b])) as Record<BusId, Bus>;
export const lineById = Object.fromEntries(LINES.map((l) => [l.id, l])) as Record<string, Line>;

// Stage names: simple letters for the main lines (the real names stay in small print).
export const LETTER: Record<string, string> = { 'ISA-VLC': 'A', 'VLC-CHI': 'B', 'CERS-CHI': 'C', 'VLC-CERS': 'D', 'CHI-STR': 'E', 'STR-BAL': 'F' };

export const TARGET_LINE = 'VLC-CHI'; // the line the attacker makes look de-energized
export const OVERLOAD_LINE = 'CERS-CHI'; // the real neighbour that takes the rerouted flow
