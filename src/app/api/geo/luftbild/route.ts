import { fetchWithTimeout, inNrw, TtlCache } from '@/lib/roof3d/geoServices';

// Luftbild (Digitale Orthophotos NRW, ca. 10 cm Bodenauflösung) als Ausschnitt um einen Punkt.
// Quelle: Geobasis NRW, Datenlizenz Deutschland – Zero 2.0.
const WMS = process.env.DOP_WMS || 'https://www.wms.nrw.de/geobasis/wms_nw_dop';
let layer: string = process.env.DOP_LAYER || 'nw_dop_rgb';
let layerChecked = false;
const cache = new TtlCache<ArrayBuffer>(6 * 3600_000, 50);

/** Falls der voreingestellte Layer nicht passt: Layernamen aus den Capabilities lesen. */
async function discoverLayer(): Promise<boolean> {
  if (layerChecked) return false;
  layerChecked = true;
  try {
    const res = await fetchWithTimeout(`${WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities`);
    const xml = await res.text();
    const names = [...xml.matchAll(/<Layer[^>]*>\s*<Name>([^<]+)<\/Name>/g)].map((m) => m[1]);
    const pick = names.find((n) => /rgb/i.test(n)) ?? names.find((n) => /dop/i.test(n) && !/overlay|info/i.test(n));
    if (pick && pick !== layer) {
      layer = pick;
      return true;
    }
  } catch {
    /* Dienst nicht erreichbar */
  }
  return false;
}

async function getMap(bbox: string): Promise<ArrayBuffer | null> {
  const url = `${WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&CRS=EPSG:25832&BBOX=${bbox}&WIDTH=1024&HEIGHT=1024&FORMAT=image/jpeg`;
  const res = await fetchWithTimeout(url, {}, 20000);
  const type = res.headers.get('content-type') ?? '';
  return res.ok && type.startsWith('image/') ? res.arrayBuffer() : null;
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const e = Number(sp.get('e'));
  const n = Number(sp.get('n'));
  const s = Math.min(100, Math.max(10, Number(sp.get('s') ?? 40)));
  if (!Number.isFinite(e) || !Number.isFinite(n) || !inNrw(e, n)) return new Response('Nur für NRW verfügbar', { status: 400 });

  const bbox = [e - s, n - s, e + s, n + s].map((x) => x.toFixed(2)).join(',');
  let buf = cache.get(bbox);
  if (!buf) {
    try {
      buf = (await getMap(bbox)) ?? ((await discoverLayer()) ? await getMap(bbox) : null) ?? undefined;
    } catch {
      buf = undefined;
    }
    if (!buf) return new Response('Luftbild nicht verfügbar', { status: 502 });
    cache.set(bbox, buf);
  }
  return new Response(buf, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' } });
}
