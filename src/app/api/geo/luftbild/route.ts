import { fetchWithTimeout, inNrw, TtlCache } from '@/lib/roof3d/geoServices';

// Luftbild (Digitale Orthophotos NRW, ca. 10 cm Bodenauflösung) als Ausschnitt um einen Punkt.
// Quelle: Geobasis NRW, Datenlizenz Deutschland – Zero 2.0.
const WMS = 'https://www.wms.nrw.de/geobasis/wms_nw_dop';
const LAYER = process.env.DOP_LAYER || 'nw_dop_rgb';
const cache = new TtlCache<ArrayBuffer>(6 * 3600_000, 50);

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const e = Number(sp.get('e'));
  const n = Number(sp.get('n'));
  const s = Math.min(100, Math.max(10, Number(sp.get('s') ?? 40)));
  if (!Number.isFinite(e) || !Number.isFinite(n) || !inNrw(e, n)) return new Response('Nur für NRW verfügbar', { status: 400 });

  const bbox = [e - s, n - s, e + s, n + s].map((x) => x.toFixed(2)).join(',');
  const key = `${bbox}|${LAYER}`;
  let buf = cache.get(key);
  if (!buf) {
    const url = `${WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${LAYER}&STYLES=&CRS=EPSG:25832&BBOX=${bbox}&WIDTH=1024&HEIGHT=1024&FORMAT=image/jpeg`;
    try {
      const res = await fetchWithTimeout(url, {}, 20000);
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok || !type.startsWith('image/')) return new Response('Luftbild nicht verfügbar', { status: 502 });
      buf = await res.arrayBuffer();
      cache.set(key, buf);
    } catch {
      return new Response('Luftbild nicht erreichbar', { status: 502 });
    }
  }
  return new Response(buf, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400' } });
}
