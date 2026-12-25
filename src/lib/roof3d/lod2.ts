import 'server-only';
import type { Building } from './geometry';
import { fetchWithTimeout, TtlCache } from './geoServices';
import { parseCityGml, parseCityJson, pickBuilding, toLocalBuilding, type RawBuilding } from './lod2Parse';

// 3D-Gebäudemodell NRW (LoD2) über die OGC API Features der Geobasis NRW.
// Lizenz: Datenlizenz Deutschland – Zero – Version 2.0.
const BASE = process.env.LOD2_API || 'https://ogc-api.nrw.de/3dg/v1';
const EPSG25832 = 'http://www.opengis.net/def/crs/EPSG/0/25832';
const SEARCH_RADIUS_M = 30;

let collectionId: string | null = process.env.LOD2_COLLECTION || null;
const cache = new TtlCache<Building | null>(24 * 3600_000, 300);

async function findCollection(): Promise<string> {
  if (collectionId) return collectionId;
  const res = await fetchWithTimeout(`${BASE}/collections?f=json`, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`collections ${res.status}`);
  const data = (await res.json()) as { collections: { id: string; title?: string }[] };
  const pick =
    data.collections.find((c) => /^building$/i.test(c.id)) ??
    data.collections.find((c) => /building|geb(ae|ä)ude/i.test(`${c.id} ${c.title ?? ''}`) && !/part|teil/i.test(c.id)) ??
    data.collections[0];
  if (!pick) throw new Error('keine Collection gefunden');
  collectionId = pick.id;
  return pick.id;
}

/** Versucht nacheinander CityJSON und CityGML – je nachdem, was der Dienst liefert. */
async function fetchBuildings(e: number, n: number): Promise<RawBuilding[]> {
  const id = await findCollection();
  const r = SEARCH_RADIUS_M;
  const bbox = [e - r, n - r, e + r, n + r].map((x) => x.toFixed(2)).join(',');
  const common = `bbox=${bbox}&bbox-crs=${encodeURIComponent(EPSG25832)}&crs=${encodeURIComponent(EPSG25832)}&limit=50`;
  const attempts: { f: string; accept: string; parse: (t: string) => RawBuilding[] }[] = [
    { f: 'cityjson', accept: 'application/city+json', parse: parseCityJson },
    { f: 'cityjsonseq', accept: 'application/city+json-seq', parse: parseCityJson },
    { f: 'gml', accept: 'application/gml+xml', parse: parseCityGml },
  ];
  let lastErr: unknown = null;
  for (const a of attempts) {
    try {
      const res = await fetchWithTimeout(`${BASE}/collections/${encodeURIComponent(id)}/items?${common}&f=${a.f}`, { headers: { accept: a.accept } }, 20000);
      if (!res.ok) {
        lastErr = new Error(`${a.f} ${res.status}`);
        continue;
      }
      const list = a.parse(await res.text());
      if (list.length) return list;
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr;
  return [];
}

export async function loadLod2Building(e: number, n: number): Promise<Building | null> {
  const key = `${Math.round(e)}|${Math.round(n)}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const raw = pickBuilding(await fetchBuildings(e, n), e, n);
  const building = raw ? toLocalBuilding(raw, e, n) : null;
  cache.set(key, building);
  return building;
}
