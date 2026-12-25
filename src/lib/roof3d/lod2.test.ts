import { describe, expect, it } from 'vitest';
import { analyzePlane, compassCode } from './geometry';
import { parseCityGml, parseCityJson, pickBuilding, toLocalBuilding } from './lod2Parse';

// Satteldach 10 × 8 m, Traufe 6 m, First 9 m, First in Ost-West-Richtung, bei E 393500 / N 5708050
const E = 393500;
const N = 5708050;
const g = 60; // Bodenhöhe ü. NHN

function cityJsonSample() {
  // Ganzzahlige Vertices mit transform (wie in echten Dateien)
  const v = [
    [0, 0, 0], [10, 0, 0], [10, 8, 0], [0, 8, 0], // Boden
    [0, 0, 6], [10, 0, 6], [10, 8, 6], [0, 8, 6], // Traufe
    [0, 4, 9], [10, 4, 9], // First
  ].map(([x, y, z]) => [x * 1000, y * 1000, z * 1000]);
  return {
    type: 'CityJSON',
    version: '2.0',
    transform: { scale: [0.001, 0.001, 0.001], translate: [E - 5, N - 4, g] },
    vertices: v,
    CityObjects: {
      haus: {
        type: 'Building',
        geometry: [{
          type: 'MultiSurface', lod: '2',
          boundaries: [[[0, 3, 2, 1]], [[4, 5, 9, 8]], [[6, 7, 8, 9]], [[0, 1, 5, 4]]],
          semantics: { surfaces: [{ type: 'GroundSurface' }, { type: 'RoofSurface' }, { type: 'WallSurface' }], values: [0, 1, 1, 2] },
        }],
      },
    },
  };
}

const gml = `<?xml version="1.0"?><core:CityModel xmlns:core="x" xmlns:bldg="y" xmlns:gml="z">
<core:cityObjectMember><bldg:Building gml:id="DENW_1">
<bldg:boundedBy><bldg:RoofSurface><bldg:lod2MultiSurface><gml:MultiSurface><gml:surfaceMember><gml:Polygon><gml:exterior><gml:LinearRing>
<gml:posList srsDimension="3">${E - 5} ${N - 4} ${g + 6} ${E + 5} ${N - 4} ${g + 6} ${E + 5} ${N} ${g + 9} ${E - 5} ${N} ${g + 9} ${E - 5} ${N - 4} ${g + 6}</gml:posList>
</gml:LinearRing></gml:exterior></gml:Polygon></gml:surfaceMember></gml:MultiSurface></bldg:lod2MultiSurface></bldg:RoofSurface></bldg:boundedBy>
<bldg:boundedBy><bldg:RoofSurface><bldg:lod2MultiSurface><gml:MultiSurface><gml:surfaceMember><gml:Polygon><gml:exterior><gml:LinearRing>
<gml:posList srsDimension="3">${E + 5} ${N + 4} ${g + 6} ${E - 5} ${N + 4} ${g + 6} ${E - 5} ${N} ${g + 9} ${E + 5} ${N} ${g + 9} ${E + 5} ${N + 4} ${g + 6}</gml:posList>
</gml:LinearRing></gml:exterior></gml:Polygon></gml:surfaceMember></gml:MultiSurface></bldg:lod2MultiSurface></bldg:RoofSurface></bldg:boundedBy>
<bldg:boundedBy><bldg:GroundSurface><gml:Polygon><gml:exterior><gml:LinearRing>
<gml:posList>${E - 5} ${N - 4} ${g} ${E - 5} ${N + 4} ${g} ${E + 5} ${N + 4} ${g} ${E + 5} ${N - 4} ${g} ${E - 5} ${N - 4} ${g}</gml:posList>
</gml:LinearRing></gml:exterior></gml:Polygon></bldg:GroundSurface></bldg:boundedBy>
</bldg:Building></core:cityObjectMember>
<core:cityObjectMember><bldg:Building gml:id="DENW_2"><bldg:boundedBy><bldg:RoofSurface><gml:Polygon><gml:exterior><gml:LinearRing>
<gml:posList>${E + 40} ${N} ${g + 5} ${E + 50} ${N} ${g + 5} ${E + 50} ${N + 8} ${g + 5} ${E + 40} ${N + 8} ${g + 5}</gml:posList>
</gml:LinearRing></gml:exterior></gml:Polygon></bldg:RoofSurface></bldg:boundedBy></bldg:Building></core:cityObjectMember>
</core:CityModel>`;

function checkSattel(b: ReturnType<typeof toLocalBuilding>) {
  expect(b.roofPlanes).toHaveLength(2);
  const frames = b.roofPlanes.map(analyzePlane);
  const dirs = frames.map((f) => compassCode(f.azimuthDeg)).sort();
  expect(dirs).toEqual(['N', 'S']);
  for (const f of frames) {
    expect(f.pitchDeg).toBeCloseTo((Math.atan(3 / 4) * 180) / Math.PI, 3); // 36,87°
    expect(f.widthM).toBeCloseTo(10, 3);
    expect(f.slopeLengthM).toBeCloseTo(5, 3); // √(4² + 3²)
  }
  expect(b.groundZ).toBeCloseTo(g, 3);
  expect(b.wallHeight).toBeCloseTo(6, 3);
}

describe('LoD2-Auswertung', () => {
  it('liest CityJSON mit transform und Semantik', () => {
    const list = parseCityJson(JSON.stringify(cityJsonSample()));
    expect(list).toHaveLength(1);
    const raw = pickBuilding(list, E, N)!;
    checkSattel(toLocalBuilding(raw, E, N));
  });

  it('liest CityJSONSeq (eine Zeile je Objekt)', () => {
    const s = cityJsonSample();
    const seq = [JSON.stringify({ type: 'CityJSON', version: '2.0', transform: s.transform, CityObjects: {}, vertices: [] }),
      JSON.stringify({ type: 'CityJSONFeature', id: 'haus', CityObjects: s.CityObjects, vertices: s.vertices })].join('\n');
    const raw = pickBuilding(parseCityJson(seq), E, N)!;
    checkSattel(toLocalBuilding(raw, E, N));
  });

  it('liest CityGML und wählt das Gebäude am Adresspunkt', () => {
    const list = parseCityGml(gml);
    expect(list).toHaveLength(2);
    const raw = pickBuilding(list, E + 1, N + 1)!;
    expect(raw.id).toBe('DENW_1');
    checkSattel(toLocalBuilding(raw, E, N));
  });

  it('nimmt das nächste Gebäude, wenn der Punkt daneben liegt', () => {
    expect(pickBuilding(parseCityGml(gml), E + 45, N - 3)?.id).toBe('DENW_2');
    expect(pickBuilding(parseCityGml(gml), E + 200, N)).toBeNull();
  });
});
