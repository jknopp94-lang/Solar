import type { Building, RoofPlane, Vec2, Vec3 } from './geometry';

export type ManualRoofType = 'satteldach' | 'pultdach' | 'walmdach' | 'flachdach';

export interface ManualRoof {
  type: ManualRoofType;
  /** Länge der Traufe der Hauptdachfläche (m) */
  eaveLengthM: number;
  /** Gebäudetiefe quer zum First (m) */
  depthM: number;
  pitchDeg: number;
  wallHeightM: number;
  /** Fallrichtung der Hauptdachfläche (0 = Nord, 180 = Süd) */
  azimuthDeg: number;
  /** Verschiebung auf dem Luftbild (m), um das Modell auszurichten */
  offsetX: number;
  offsetY: number;
}

export const DEFAULT_MANUAL: ManualRoof = {
  type: 'satteldach', eaveLengthM: 10, depthM: 9, pitchDeg: 35, wallHeightM: 6, azimuthDeg: 180, offsetX: 0, offsetY: 0,
};

const rad = (d: number) => (d * Math.PI) / 180;

/** Erzeugt ein einfaches Gebäude mit Standard-Dachform. */
export function buildManual(m: ManualRoof): Building {
  const L = Math.max(1, m.eaveLengthM);
  const D = Math.max(1, m.depthM);
  const H = Math.max(2, m.wallHeightM);
  const t = Math.tan(rad(Math.min(75, Math.max(0, m.pitchDeg))));
  const x = L / 2;
  const y = D / 2;
  const planes: RoofPlane[] = [];
  const P = (px: number, py: number, pz: number): Vec3 => ({ x: px, y: py, z: pz });

  switch (m.type) {
    case 'flachdach':
      planes.push({ id: 'f1', name: 'Flachdach', polygon: [P(-x, -y, H), P(x, -y, H), P(x, y, H), P(-x, y, H)] });
      break;
    case 'pultdach':
      planes.push({ id: 'p1', name: 'Pultdach', polygon: [P(-x, -y, H), P(x, -y, H), P(x, y, H + D * t), P(-x, y, H + D * t)] });
      break;
    case 'satteldach': {
      const r = H + y * t;
      planes.push({ id: 's1', name: 'Hauptdachfläche', polygon: [P(-x, -y, H), P(x, -y, H), P(x, 0, r), P(-x, 0, r)] });
      planes.push({ id: 's2', name: 'Rückseite', polygon: [P(x, y, H), P(-x, y, H), P(-x, 0, r), P(x, 0, r)] });
      break;
    }
    case 'walmdach': {
      const r = H + y * t;
      const ridge = Math.max(0, x - y); // halbe Firstlänge
      planes.push({ id: 'w1', name: 'Hauptdachfläche', polygon: [P(-x, -y, H), P(x, -y, H), P(ridge, 0, r), P(-ridge, 0, r)] });
      planes.push({ id: 'w2', name: 'Rückseite', polygon: [P(x, y, H), P(-x, y, H), P(-ridge, 0, r), P(ridge, 0, r)] });
      planes.push({ id: 'w3', name: 'Walm rechts', polygon: [P(x, -y, H), P(x, y, H), P(ridge, 0, r)] });
      planes.push({ id: 'w4', name: 'Walm links', polygon: [P(-x, y, H), P(-x, -y, H), P(-ridge, 0, r)] });
      break;
    }
  }

  // Drehen: Hauptfläche fällt in der Grundform nach Süden (Azimut 180).
  const th = rad(180 - m.azimuthDeg);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const rot = (p: { x: number; y: number }) => ({ x: p.x * c - p.y * s + m.offsetX, y: p.x * s + p.y * c + m.offsetY });
  const footprint: Vec2[] = [rot({ x: -x, y: -y }), rot({ x, y: -y }), rot({ x, y }), rot({ x: -x, y })];
  return {
    footprint,
    groundZ: 0,
    wallHeight: H,
    source: 'manuell',
    roofPlanes: planes.map((pl) => ({ ...pl, polygon: pl.polygon.map((p) => ({ ...rot(p), z: p.z })) })),
  };
}

/** Übernimmt die per Ziegelzählung gemessene Hauptdachfläche in das manuelle Modell. */
export function applyTileMeasure(m: ManualRoof, widthM: number, slopeLengthM: number): ManualRoof {
  const horiz = slopeLengthM * Math.cos(rad(m.pitchDeg));
  const depth = m.type === 'pultdach' || m.type === 'flachdach' ? (m.type === 'flachdach' ? slopeLengthM : horiz) : 2 * horiz;
  return { ...m, eaveLengthM: widthM, depthM: Math.round(depth * 100) / 100 };
}
