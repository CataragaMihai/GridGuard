// Towns shown on the map (approximate centre coordinates). `big` gets a larger label.
export interface Town { n: string; lon: number; lat: number; big?: boolean }

export const TOWNS: Town[] = [
  { n: 'Chișinău', lon: 28.86, lat: 47.01, big: true },
  { n: 'Bălți', lon: 27.93, lat: 47.76, big: true },
  { n: 'Tiraspol', lon: 29.62, lat: 46.84, big: true },
  { n: 'Cahul', lon: 28.19, lat: 45.9, big: true },
  { n: 'Orhei', lon: 28.82, lat: 47.38 },
  { n: 'Ungheni', lon: 27.8, lat: 47.21 },
  { n: 'Soroca', lon: 28.3, lat: 48.16 },
  { n: 'Edineț', lon: 27.31, lat: 48.17 },
  { n: 'Briceni', lon: 27.08, lat: 48.36 },
  { n: 'Ocnița', lon: 27.44, lat: 48.42 },
  { n: 'Dondușeni', lon: 27.58, lat: 48.22 },
  { n: 'Drochia', lon: 27.81, lat: 48.03 },
  { n: 'Florești', lon: 28.3, lat: 47.89 },
  { n: 'Rîșcani', lon: 27.55, lat: 47.96 },
  { n: 'Glodeni', lon: 27.51, lat: 47.77 },
  { n: 'Fălești', lon: 27.71, lat: 47.57 },
  { n: 'Sîngerei', lon: 28.14, lat: 47.64 },
  { n: 'Telenești', lon: 28.36, lat: 47.5 },
  { n: 'Șoldănești', lon: 28.8, lat: 47.82 },
  { n: 'Rezina', lon: 28.96, lat: 47.75 },
  { n: 'Camenca', lon: 28.71, lat: 48.03 },
  { n: 'Călărași', lon: 28.31, lat: 47.25 },
  { n: 'Nisporeni', lon: 28.18, lat: 47.08 },
  { n: 'Criuleni', lon: 29.04, lat: 47.21 },
  { n: 'Grigoriopol', lon: 29.3, lat: 47.15 },
  { n: 'Ialoveni', lon: 28.78, lat: 46.94 },
  { n: 'Hîncești', lon: 28.59, lat: 46.83 },
  { n: 'Anenii Noi', lon: 29.23, lat: 46.88 },
  { n: 'Bender', lon: 29.48, lat: 46.83 },
  { n: 'Căușeni', lon: 29.41, lat: 46.64 },
  { n: 'Slobozia', lon: 29.7, lat: 46.73 },
  { n: 'Ștefan Vodă', lon: 29.66, lat: 46.51 },
  { n: 'Cimișlia', lon: 28.78, lat: 46.52 },
  { n: 'Leova', lon: 28.25, lat: 46.48 },
  { n: 'Basarabeasca', lon: 28.96, lat: 46.33 },
  { n: 'Comrat', lon: 28.66, lat: 46.3 },
  { n: 'Cantemir', lon: 28.2, lat: 46.28 },
  { n: 'Ceadîr-Lunga', lon: 28.83, lat: 46.06 },
  { n: 'Taraclia', lon: 28.67, lat: 45.9 },
  { n: 'Giurgiulești', lon: 28.19, lat: 45.48 },
];

// Power plants drawn with icons (live MW comes from the bus they sit on).
export interface Plant { n: string; lon: number; lat: number; kind: 'thermal' | 'hydro' | 'wind'; bus: string }
export const PLANTS: Plant[] = [
  { n: 'CET-2', lon: 28.905, lat: 46.977, kind: 'thermal', bus: 'CHI' },
  { n: 'CET Nord', lon: 27.95, lat: 47.74, kind: 'thermal', bus: 'BAL' },
  { n: 'CERS', lon: 29.92, lat: 46.62, kind: 'thermal', bus: 'CERS' },
  { n: 'CHE Costești', lon: 27.22, lat: 47.89, kind: 'hydro', bus: 'COS' },
  { n: 'CHE Dubăsari', lon: 29.14, lat: 47.29, kind: 'hydro', bus: 'DUB' },
  { n: 'Eolian', lon: 28.47, lat: 45.75, kind: 'wind', bus: 'VLC' },
];

// Human-impact conversion (estimates): ~1.25 M households share the 646.3 MW night load; ~2.6 people per household.
export const HOMES_PER_MW = 1_250_000 / 646.3;
export const PEOPLE_PER_HOME = 2.6;
