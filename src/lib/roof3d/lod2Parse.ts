// Auswertung von 3D-Gebäudemodellen (LoD2) in den Standardformaten CityJSON und CityGML.
// Ergebnis: Dachflächen (RoofSurface) und Grundfläche (GroundSurface) je Gebäude
// in Weltkoordinaten (UTM 32, Meter, Höhe in Metern).

import { analyzePlane, pointInPolygon, polygonArea2D, type Building, type RoofPlane, type Vec2, type Vec3 } from './geometry';
import { toUtm32 } from './utm';

export interface RawBuilding {
  id: string;
  roofs: Vec3[][];
  grounds: Vec3[][];
}

type Num3 = [number, number, number];

// ---------- CityJSON ----------

interface CJObject {
  type: string;
  parents?: string[];
  geometry?: { type: string; boundaries: unknown; semantics?: { surfaces: { type: string }[]; values: unknown } }[];
}

/** Liest CityJSON (eine Datei) oder CityJSONSeq (Zeilen mit CityJSON + CityJSONFeature). */
export function parseCityJson(text: string): RawBuilding[] {
  let docs: Record<string, unknown>[];
  try {
    docs = [JSON.parse(text)];
  } catch {
    // CityJSONSeq: ein JSON-Objekt pro Zeile
    docs = text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  }
  let transform: { scale: Num3; translate: Num3 } | undefined;
  const out = new Map<string, RawBuilding>();

  for (const doc of docs as { transform?: { scale: Num3; translate: Num3 }; CityObjects?: unknown; vertices?: unknown }[]) {
    if (doc.transform) transform = doc.transform;
    if (!doc.CityObjects || !doc.vertices) continue;
    const t = doc.transform ?? transform;
    const verts: Vec3[] = (doc.vertices as Num3[]).map(([x, y, z]) =>
      t ? { x: x * t.scale[0] + t.translate[0], y: y * t.scale[1] + t.translate[1], z: z * t.scale[2] + t.translate[2] } : { x, y, z },
    );
    const objects = doc.CityObjects as Record<string, CJObject>;
    for (const [id, obj] of Object.entries(objects)) {
      if (!/^Building/.test(obj.type) || !obj.geometry?.length) continue;
      // Gebäudeteile dem übergeordneten Gebäude zuordnen
      const rootId = obj.parents?.[0] && objects[obj.parents[0]] ? obj.parents[0] : id;
      const b = out.get(rootId) ?? { id: rootId, roofs: [], grounds: [] };
      // höchste LoD-Geometrie verwenden
      const geom = [...obj.geometry].sort((p, q) => Number((q as { lod?: string }).lod ?? 0) - Number((p as { lod?: string }).lod ?? 0))[0];
      collectSurfaces(geom, verts, b);
      out.set(rootId, b);
    }
  }
  return [...out.values()].filter((b) => b.roofs.length > 0);
}

function collectSurfaces(geom: NonNullable<CJObject['geometry']>[number], verts: Vec3[], b: RawBuilding) {
  const sem = geom.semantics;
  const typeOf = (idx: unknown) => (typeof idx === 'number' && sem ? sem.surfaces[idx]?.type : undefined);
  const ring = (r: number[]) => r.map((i) => verts[i]).filter(Boolean);
  const addSurface = (surface: number[][], semIdx: unknown) => {
    const type = typeOf(semIdx);
    const outer = ring(surface[0] ?? []);
    if (outer.length < 3) return;
    if (type === 'RoofSurface') b.roofs.push(outer);
    else if (type === 'GroundSurface') b.grounds.push(outer);
  };
  const bnd = geom.boundaries as unknown;
  const vals = sem?.values as unknown;
  if (geom.type === 'Solid') {
    (bnd as number[][][][]).forEach((shell, si) => shell.forEach((surf, fi) => addSurface(surf, (vals as unknown[][] | undefined)?.[si]?.[fi])));
  } else if (geom.type === 'MultiSolid' || geom.type === 'CompositeSolid') {
    (bnd as number[][][][][]).forEach((solid, so) =>
      solid.forEach((shell, si) => shell.forEach((surf, fi) => addSurface(surf, (vals as unknown[][][] | undefined)?.[so]?.[si]?.[fi]))),
    );
  } else if (geom.type === 'MultiSurface' || geom.type === 'CompositeSurface') {
    (bnd as number[][][]).forEach((surf, fi) => addSurface(surf, (vals as unknown[] | undefined)?.[fi]));
  }
}

// ---------- CityGML (GML 3) ----------

function parsePosList(s: string): Vec3[] {
  const n = s.trim().split(/\s+/).map(Number);
  const pts: Vec3[] = [];
  for (let i = 0; i + 2 < n.length; i += 3) pts.push({ x: n[i], y: n[i + 1], z: n[i + 2] });
  return pts;
}

function exteriorRings(block: string): Vec3[][] {
  const rings: Vec3[][] = [];
  const exteriors = block.match(/<(?:gml:)?exterior>[\s\S]*?<\/(?:gml:)?exterior>/g) ?? [];
  for (const ex of exteriors) {
    const pl = ex.match(/<(?:gml:)?posList[^>]*>([\s\S]*?)<\/(?:gml:)?posList>/);
    if (pl) rings.push(parsePosList(pl[1]));
    else {
      const pos = [...ex.matchAll(/<(?:gml:)?pos[^>]*>([\s\S]*?)<\/(?:gml:)?pos>/g)].map((m) => parsePosList(m[1])[0]).filter(Boolean);
      if (pos.length) rings.push(pos);
    }
  }
  return rings.map((r) => (r.length > 3 && sameXY(r[0], r[r.length - 1]) ? r.slice(0, -1) : r)).filter((r) => r.length >= 3);
}

const sameXY = (a: Vec3, b: Vec3) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6;

export function parseCityGml(xml: string): RawBuilding[] {
  const out: RawBuilding[] = [];
  // Oberste Gebäude-Elemente (Gebäudeteile stecken darin und werden mitgenommen)
  const members = xml.split(/<(?:core:)?cityObjectMember|<(?:wfs:)?member|<sf:featureMember/).slice(1);
  const blocks = members.length ? members : [xml];
  blocks.forEach((blk, i) => {
    if (!/Building/.test(blk)) return;
    const id = blk.match(/gml:id="([^"]+)"/)?.[1] ?? `b${i}`;
    const roofs = (blk.match(/<bldg:RoofSurface[\s\S]*?<\/bldg:RoofSurface>/g) ?? []).flatMap(exteriorRings);
    const grounds = (blk.match(/<bldg:GroundSurface[\s\S]*?<\/bldg:GroundSurface>/g) ?? []).flatMap(exteriorRings);
    if (roofs.length) out.push({ id, roofs, grounds });
  });
  return out;
}

// ---------- Auswahl und Umrechnung ----------

/** Längen-/Breitengrade erkennen und nach UTM 32 umrechnen. */
function ensureUtm(b: RawBuilding): RawBuilding {
  const p = b.roofs[0]?.[0];
  if (!p || Math.abs(p.x) > 180 || Math.abs(p.y) > 90) return b;
  const conv = (r: Vec3[]) => r.map((q) => ({ ...toUtm32(q.y, q.x), z: q.z })).map((q) => ({ x: q.e, y: q.n, z: q.z }));
  return { ...b, roofs: b.roofs.map(conv), grounds: b.grounds.map(conv) };
}

function footprintOf(b: RawBuilding): Vec2[][] {
  if (b.grounds.length) return b.grounds.map((g) => g.map((p) => ({ x: p.x, y: p.y })));
  return b.roofs.map((r) => r.map((p) => ({ x: p.x, y: p.y })));
}

/** Wählt das Gebäude, das den Punkt enthält, sonst das nächstgelegene (max. 25 m). */
export function pickBuilding(list: RawBuilding[], e: number, n: number): RawBuilding | null {
  const utm = list.map(ensureUtm);
  const hit = utm.find((b) => footprintOf(b).some((poly) => pointInPolygon({ x: e, y: n }, poly)));
  if (hit) return hit;
  let best: RawBuilding | null = null;
  let bestD = 25;
  for (const b of utm) {
    const pts = b.roofs.flat();
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const d = Math.hypot(cx - e, cy - n);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** Wandelt ein Rohgebäude in das lokale Modell des Planers um (Nullpunkt = Adresspunkt). */
export function toLocalBuilding(b: RawBuilding, e: number, n: number): Building {
  const loc = (p: Vec3): Vec3 => ({ x: p.x - e, y: p.y - n, z: p.z });
  const roofs = b.roofs.map((r) => r.map(loc));
  const grounds = b.grounds.map((r) => r.map(loc));
  const allRoofZ = roofs.flat().map((p) => p.z);
  const groundZ = grounds.length ? Math.min(...grounds.flat().map((p) => p.z)) : Math.min(...allRoofZ) - 6;
  const eaveZ = Math.min(...allRoofZ);
  const planes: RoofPlane[] = roofs
    .map((poly, i) => ({ id: `r${i + 1}`, name: `Dachfläche ${i + 1}`, polygon: poly }))
    .filter((pl) => analyzePlane(pl).areaM2 >= 2);
  // Größte Grundfläche als Umriss für die Wände
  const footprint = grounds.length
    ? grounds.map((g) => g.map((p) => ({ x: p.x, y: p.y }))).sort((p, q) => polygonArea2D(q) - polygonArea2D(p))[0]
    : convexHull(roofs.flat().map((p) => ({ x: p.x, y: p.y })));
  // Größte Flächen zuerst benennen
  planes.sort((p, q) => analyzePlane(q).areaM2 - analyzePlane(p).areaM2);
  planes.forEach((p, i) => (p.name = `Dachfläche ${i + 1}`));
  return { footprint, groundZ, wallHeight: Math.max(2, eaveZ - groundZ), roofPlanes: planes, source: 'lod2', origin: { e, n } };
}

function convexHull(pts: Vec2[]): Vec2[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const crossZ = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && crossZ(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Vec2[] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && crossZ(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
