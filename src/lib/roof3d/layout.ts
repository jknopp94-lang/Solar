import { distToPolygonEdge, pointInPolygon, type Vec2 } from './geometry';

export interface LayoutOptions {
  moduleHeightM: number; // lange Seite
  moduleWidthM: number; // kurze Seite
  orientation: 'hoch' | 'quer';
  /** Mindestabstand zum Dachrand (Traufe, Ortgang, First, Kehlen) */
  marginM: number;
  /** Fuge zwischen Modulen */
  gapM: number;
}

export interface PlacedModule {
  /** Schlüssel für das Ein-/Ausblenden einzelner Module (Spalte:Reihe) */
  key: string;
  u: number; // linke untere Ecke in Dachkoordinaten
  v: number;
  w: number; // Ausdehnung entlang der Traufe
  h: number; // Ausdehnung bergauf
}

/**
 * Belegt eine Dachfläche (Umriss in Dachkoordinaten, u entlang der Traufe, v bergauf)
 * rasterförmig mit Modulen. Ein Modul zählt, wenn alle vier Ecken und der Mittelpunkt
 * innerhalb des Umrisses liegen und den Randabstand einhalten. Es werden mehrere
 * Rasterverschiebungen probiert und die mit den meisten Modulen genommen.
 */
export function layoutModules(outline: Vec2[], o: LayoutOptions): PlacedModule[] {
  if (outline.length < 3) return [];
  const w = o.orientation === 'hoch' ? o.moduleWidthM : o.moduleHeightM;
  const h = o.orientation === 'hoch' ? o.moduleHeightM : o.moduleWidthM;
  const stepU = w + o.gapM;
  const stepV = h + o.gapM;
  const maxU = Math.max(...outline.map((p) => p.x));
  const maxV = Math.max(...outline.map((p) => p.y));
  const minU = Math.min(...outline.map((p) => p.x));
  const minV = Math.min(...outline.map((p) => p.y));

  const fits = (u: number, v: number) => {
    const pts: Vec2[] = [
      { x: u, y: v }, { x: u + w, y: v }, { x: u, y: v + h }, { x: u + w, y: v + h }, { x: u + w / 2, y: v + h / 2 },
      { x: u + w / 2, y: v }, { x: u + w / 2, y: v + h }, { x: u, y: v + h / 2 }, { x: u + w, y: v + h / 2 },
    ];
    return pts.every((p) => pointInPolygon(p, outline) && distToPolygonEdge(p, outline) >= o.marginM - 1e-6);
  };

  let best: PlacedModule[] = [];
  const shifts = [0, 0.25, 0.5, 0.75];
  for (const su of shifts) {
    for (const sv of [0, 0.5]) {
      const placed: PlacedModule[] = [];
      const u0 = minU + o.marginM + su * stepU;
      const v0 = minV + o.marginM + sv * stepV;
      for (let j = 0, v = v0; v + h <= maxV - o.marginM + 1e-6; j++, v += stepV) {
        for (let i = 0, u = u0; u + w <= maxU - o.marginM + 1e-6; i++, u += stepU) {
          if (fits(u, v)) placed.push({ key: `${i}:${j}`, u, v, w, h });
        }
      }
      if (placed.length > best.length) best = placed;
    }
  }
  return best;
}
