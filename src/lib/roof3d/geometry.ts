// Geometrie für Dachflächen: lokales Koordinatensystem in Metern
// (x = Osten, y = Norden, z = oben).

export interface Vec2 { x: number; y: number }
export interface Vec3 { x: number; y: number; z: number }

export interface RoofPlane {
  id: string;
  name: string;
  /** Eckpunkte der Dachfläche in 3D (Reihenfolge beliebig, aber als geschlossener Umriss). */
  polygon: Vec3[];
}

export interface Building {
  /** Grundriss (z = Bodenhöhe) */
  footprint: Vec2[];
  groundZ: number;
  /** Höhe der Wände (Traufe) relativ zu groundZ – nur für die Darstellung */
  wallHeight: number;
  roofPlanes: RoofPlane[];
  source: 'lod2' | 'manuell';
  /** UTM-32-Koordinaten des lokalen Nullpunkts (für Luftbild) */
  origin?: { e: number; n: number };
}

/** Analyse einer Dachfläche: Neigung, Ausrichtung und ebenes 2D-Koordinatensystem. */
export interface PlaneFrame {
  normal: Vec3;
  /** Neigung in Grad (0 = flach) */
  pitchDeg: number;
  /** Azimut der Fallrichtung in Grad (0 = Nord, 90 = Ost, 180 = Süd, 270 = West) */
  azimuthDeg: number;
  /** Einheitsvektor entlang der Traufe (waagerecht) */
  u: Vec3;
  /** Einheitsvektor in der Dachebene, vom Traufe zum First (bergauf) */
  v: Vec3;
  origin: Vec3;
  /** Umriss in Dachkoordinaten (u entlang Traufe, v bergauf), auf min = 0 verschoben */
  outline: Vec2[];
  widthM: number;
  slopeLengthM: number;
  areaM2: number;
}

export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const scale = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const length = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

/** Flächennormale nach Newell (robust auch bei leicht unebenen Polygonen), nach oben zeigend. */
export function newellNormal(poly: Vec3[]): Vec3 {
  let n = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    n = add(n, { x: (a.y - b.y) * (a.z + b.z), y: (a.z - b.z) * (a.x + b.x), z: (a.x - b.x) * (a.y + b.y) });
  }
  n = normalize(n);
  return n.z < 0 ? scale(n, -1) : n;
}

export function polygonArea2D(p: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return Math.abs(a) / 2;
}

const deg = (r: number) => (r * 180) / Math.PI;

export function analyzePlane(plane: RoofPlane): PlaneFrame {
  const poly = plane.polygon;
  const normal = newellNormal(poly);
  const pitchDeg = deg(Math.acos(Math.min(1, Math.max(-1, normal.z))));
  const flat = pitchDeg < 3;
  // Fallrichtung = horizontale Komponente der Normalen. Bei Flachdächern: nach Süden.
  const azimuthDeg = flat ? 180 : (deg(Math.atan2(normal.x, normal.y)) + 360) % 360;
  const down = flat ? { x: 0, y: -1, z: 0 } : normalize({ x: normal.x, y: normal.y, z: 0 });
  // u: waagerecht entlang der Traufe (von unten betrachtet von links nach rechts), v: bergauf in der Dachebene.
  const uu = flat ? { x: 1, y: 0, z: 0 } : normalize(cross({ x: 0, y: 0, z: 1 }, down));
  const v = normalize(cross(normal, uu));
  const raw = poly.map((p) => ({ x: dot(p, uu), y: dot(p, v) }));
  const minU = Math.min(...raw.map((p) => p.x));
  const minV = Math.min(...raw.map((p) => p.y));
  const outline = raw.map((p) => ({ x: p.x - minU, y: p.y - minV }));
  const widthM = Math.max(...outline.map((p) => p.x));
  const slopeLengthM = Math.max(...outline.map((p) => p.y));
  // Ursprung (u=0, v=0) als 3D-Punkt: Projektion zurück in die Ebene
  const p0 = poly[0];
  const d0u = dot(p0, uu) - minU;
  const d0v = dot(p0, v) - minV;
  const origin = sub(sub(p0, scale(uu, d0u)), scale(v, d0v));
  return { normal, pitchDeg, azimuthDeg, u: uu, v, origin, outline, widthM, slopeLengthM, areaM2: polygonArea2D(outline) };
}

/** Punkt in Dachkoordinaten (u, v) → 3D, optional entlang der Normalen versetzt. */
export function planeToWorld(f: PlaneFrame, u: number, v: number, offset = 0): Vec3 {
  return add(add(add(f.origin, scale(f.u, u)), scale(f.v, v)), scale(f.normal, offset));
}

export function pointInPolygon(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distToPolygonEdge(p: Vec2, poly: Vec2[]): number {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

/** Himmelsrichtung als Text (8 Sektoren). */
export function compassLabel(azimuthDeg: number): string {
  const names = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
  return names[Math.round(((azimuthDeg % 360) + 360) % 360 / 45) % 8];
}

export function compassCode(azimuthDeg: number): 'N' | 'NO' | 'O' | 'SO' | 'S' | 'SW' | 'W' | 'NW' {
  const codes = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] as const;
  return codes[Math.round(((azimuthDeg % 360) + 360) % 360 / 45) % 8];
}

/**
 * Ertragsfaktor relativ zu Süd/35° (Richtwerte für Mitteleuropa).
 * k = Kosinus der Abweichung von Süd, s = Neigungseinfluss.
 */
export function yieldFactor(azimuthDeg: number, pitchDeg: number): number {
  const dev = ((azimuthDeg - 180) * Math.PI) / 180;
  const k = Math.cos(dev);
  const t = Math.min(70, Math.max(0, pitchDeg));
  const s = Math.sin((2 * t * Math.PI) / 180) / Math.sin((70 * Math.PI) / 180);
  const s2 = t > 35 ? Math.max(s, 0.85) : s; // steile Dächer: Neigungseinfluss bleibt erhalten
  return Math.max(0.35, 0.87 + s2 * (0.13 * k + (-0.05 * k * k + 0.07 * k - 0.02)));
}

/**
 * Schneidet eine waagerechte (v = c) bzw. senkrechte (u = c) Linie mit einem Polygon
 * und liefert die innenliegenden Teilstrecken.
 */
export function clipLineToPolygon(poly: Vec2[], axis: 'u' | 'v', c: number): [Vec2, Vec2][] {
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const [ac, bc, ao, bo] = axis === 'v' ? [a.y, b.y, a.x, b.x] : [a.x, b.x, a.y, b.y];
    if (ac === bc) continue;
    // halboffenes Intervall, damit Eckpunkte nicht doppelt gezählt werden
    if (c >= Math.min(ac, bc) && c < Math.max(ac, bc)) {
      xs.push(ao + ((c - ac) / (bc - ac)) * (bo - ao));
    }
  }
  xs.sort((p, q) => p - q);
  const out: [Vec2, Vec2][] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    out.push(axis === 'v' ? [{ x: xs[i], y: c }, { x: xs[i + 1], y: c }] : [{ x: c, y: xs[i] }, { x: c, y: xs[i + 1] }]);
  }
  return out;
}

/** Skaliert eine Dachfläche in Traufrichtung (su) und bergauf (sv), z. B. nach einer Ziegelmessung. */
export function scalePlane(plane: RoofPlane, su: number, sv: number): RoofPlane {
  const f = analyzePlane(plane);
  return {
    ...plane,
    polygon: plane.polygon.map((p) => {
      const d = sub(p, f.origin);
      const du = dot(d, f.u);
      const dv = dot(d, f.v);
      const dn = dot(d, f.normal);
      return add(add(add(f.origin, scale(f.u, du * su)), scale(f.v, dv * sv)), scale(f.normal, dn));
    }),
  };
}
