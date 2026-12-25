import { describe, expect, it } from 'vitest';
import { analyzePlane, compassCode, yieldFactor } from './geometry';
import { layoutModules } from './layout';
import { applyTileMeasure, buildManual, DEFAULT_MANUAL } from './manual';
import { measureFromTiles } from './tiles';

describe('Dachflächen-Analyse', () => {
  it('erkennt Neigung, Ausrichtung und Maße eines Satteldachs', () => {
    const b = buildManual({ ...DEFAULT_MANUAL, eaveLengthM: 10, depthM: 8, pitchDeg: 40, azimuthDeg: 180 });
    const [south, north] = b.roofPlanes.map(analyzePlane);
    expect(south.pitchDeg).toBeCloseTo(40, 5);
    expect(compassCode(south.azimuthDeg)).toBe('S');
    expect(compassCode(north.azimuthDeg)).toBe('N');
    expect(south.widthM).toBeCloseTo(10, 5);
    expect(south.slopeLengthM).toBeCloseTo(4 / Math.cos((40 * Math.PI) / 180), 5);
    expect(south.areaM2).toBeCloseTo(10 * south.slopeLengthM, 5);
  });

  it('dreht das Modell auf die gewünschte Ausrichtung', () => {
    const b = buildManual({ ...DEFAULT_MANUAL, azimuthDeg: 225 });
    expect(analyzePlane(b.roofPlanes[0]).azimuthDeg).toBeCloseTo(225, 5);
  });

  it('erkennt Walmflächen als Dreiecke', () => {
    const b = buildManual({ ...DEFAULT_MANUAL, type: 'walmdach', eaveLengthM: 12, depthM: 8, pitchDeg: 30 });
    const hip = analyzePlane(b.roofPlanes[2]);
    expect(hip.areaM2).toBeCloseTo((8 * hip.slopeLengthM) / 2, 5);
    expect(compassCode(hip.azimuthDeg)).toBe('O');
  });
});

describe('Ziegelmessung', () => {
  it('berechnet das Dachmaß aus der Ziegelanzahl', () => {
    expect(measureFromTiles({ tileId: 'frankfurter', coverWidthCm: 30, gaugeCm: 33.3, columns: 34, rows: 16 })).toEqual({ widthM: 10.2, slopeLengthM: 5.33 });
  });

  it('überträgt das Maß ins Modell (Satteldach)', () => {
    const m = applyTileMeasure({ ...DEFAULT_MANUAL, pitchDeg: 45 }, 10.2, 5.33);
    expect(m.eaveLengthM).toBe(10.2);
    expect(m.depthM).toBeCloseTo(2 * 5.33 * Math.SQRT1_2, 1);
    const f = analyzePlane(buildManual(m).roofPlanes[0]);
    expect(f.slopeLengthM).toBeCloseTo(5.33, 1);
  });
});

describe('Modulbelegung', () => {
  const rect = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }];
  const opts = { moduleHeightM: 1.72, moduleWidthM: 1.13, marginM: 0.3, gapM: 0.02, orientation: 'hoch' as const };

  it('belegt ein Rechteck vollständig im Raster', () => {
    // nutzbar 9,4 × 5,4 m → 8 Spalten (1,15 m) × 3 Reihen (1,74 m)
    expect(layoutModules(rect, opts)).toHaveLength(24);
  });

  it('hält den Randabstand ein', () => {
    for (const m of layoutModules(rect, opts)) {
      expect(m.u).toBeGreaterThanOrEqual(0.3 - 1e-9);
      expect(m.u + m.w).toBeLessThanOrEqual(10 - 0.3 + 1e-9);
      expect(m.v + m.h).toBeLessThanOrEqual(6 - 0.3 + 1e-9);
    }
  });

  it('belegt Dreiecke (Walm) nur innerhalb der Fläche', () => {
    const tri = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 4, y: 5 }];
    const mods = layoutModules(tri, opts);
    expect(mods.length).toBeGreaterThan(0);
    expect(mods.length).toBeLessThan(10);
  });
});

describe('Ertragsfaktor', () => {
  it('liefert plausible Richtwerte', () => {
    expect(yieldFactor(180, 35)).toBeCloseTo(1, 2);
    expect(yieldFactor(90, 35)).toBeCloseTo(0.85, 2);
    expect(yieldFactor(0, 35)).toBeCloseTo(0.6, 2);
    expect(yieldFactor(180, 0)).toBeCloseTo(0.87, 2);
  });
});

import { toUtm32 } from './utm';
describe('UTM-Umrechnung', () => {
  it('rechnet einen bekannten Punkt in Dortmund um', () => {
    // Referenzwerte aus pyproj (EPSG:4326 → EPSG:25832)
    const a = toUtm32(51.5136, 7.4653);
    expect(a.e).toBeCloseTo(393506.835, 2);
    expect(a.n).toBeCloseTo(5708058.186, 2);
    const b = toUtm32(50.8, 6.1);
    expect(b.e).toBeCloseTo(295652.067, 2);
    expect(b.n).toBeCloseTo(5631593.679, 2);
  });
});
