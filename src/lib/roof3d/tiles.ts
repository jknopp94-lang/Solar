// Dachziegel/-steine: Aus der Anzahl der Ziegel ergibt sich das genaue Dachmaß.
// Deckbreite = sichtbare Breite eines Ziegels in der Reihe,
// Lattweite (Decklänge) = Abstand der Ziegelreihen von der Traufe zum First.

export interface TileType {
  id: string;
  label: string;
  coverWidthCm: number;
  /** typische Lattweite; viele Steine erlauben einen Bereich */
  gaugeCm: number;
  gaugeRangeCm?: [number, number];
  perM2: string;
}

export const TILE_TYPES: TileType[] = [
  { id: 'frankfurter', label: 'Betondachstein, Frankfurter Pfanne / Doppel-S', coverWidthCm: 30, gaugeCm: 33.3, gaugeRangeCm: [31.2, 34.5], perM2: 'ca. 10' },
  { id: 'beton-flach', label: 'Betondachstein, flach (z. B. Tegalit-Typ)', coverWidthCm: 30, gaugeCm: 33.3, gaugeRangeCm: [31.2, 34.5], perM2: 'ca. 10' },
  { id: 'beton-gross', label: 'Betondachstein, Großformat', coverWidthCm: 33.3, gaugeCm: 40, gaugeRangeCm: [37, 42], perM2: 'ca. 7,5' },
  { id: 'hohlfalz', label: 'Tonziegel, Hohlfalz', coverWidthCm: 21.5, gaugeCm: 31.5, gaugeRangeCm: [30, 33], perM2: 'ca. 15' },
  { id: 'doppelmulde', label: 'Tonziegel, Doppelmuldenfalz / Reformziegel', coverWidthCm: 21, gaugeCm: 34, gaugeRangeCm: [32, 35.5], perM2: 'ca. 14' },
  { id: 'ton-gross', label: 'Tonziegel, Großformat (Flachdachpfanne)', coverWidthCm: 26.5, gaugeCm: 37, gaugeRangeCm: [34, 39], perM2: 'ca. 10–11' },
  { id: 'biber', label: 'Biberschwanz (Doppeldeckung)', coverWidthCm: 18, gaugeCm: 15, gaugeRangeCm: [14, 16], perM2: 'ca. 36' },
  { id: 'eigen', label: 'Eigene Maße (am Dach nachgemessen)', coverWidthCm: 30, gaugeCm: 33, perM2: '–' },
];

export interface TileCount {
  tileId: string;
  coverWidthCm: number;
  gaugeCm: number;
  /** Anzahl Ziegel entlang der Traufe (eine Reihe) */
  columns: number;
  /** Anzahl Ziegelreihen von der Traufe bis zum First */
  rows: number;
}

/** Maße aus der Ziegelzählung. Der First- bzw. Ortgangüberstand wird nicht mitgezählt. */
export function measureFromTiles(c: TileCount): { widthM: number; slopeLengthM: number } {
  return {
    widthM: round2((c.columns * c.coverWidthCm) / 100),
    slopeLengthM: round2((c.rows * c.gaugeCm) / 100),
  };
}

/** Umgekehrt: Wie viele Ziegel müsste eine Fläche dieser Größe haben? (Hilfe beim Zählen) */
export function expectedTiles(widthM: number, slopeLengthM: number, coverWidthCm: number, gaugeCm: number) {
  return { columns: Math.round((widthM * 100) / coverWidthCm), rows: Math.round((slopeLengthM * 100) / gaugeCm) };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
