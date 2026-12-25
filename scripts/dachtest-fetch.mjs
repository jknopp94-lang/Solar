// Dachtest, Schritt 1: zufällige Wohnhäuser in Dortmund wählen und Google-Daten holen.
// - Adresse: Zufallspunkt + Nominatim-Rückwärtssuche (nur Treffer mit Hausnummer)
// - Google Maps Static (Satellit, Zoom 20) mit 1-m-Raster zum Ausmessen
// - Google Street View Static (Blick vom Panorama auf das Haus)
// - Google Solar API (Dachsegmente: Neigung, Ausrichtung, Fläche) als unabhängige Gegenprüfung
// Der API-Schlüssel wird als Netzwerk-Secret (Header X-Goog-Api-Key) vom Proxy ergänzt
// oder aus GOOGLE_MAPS_API_KEY gelesen.
// Aufruf: NODE_USE_ENV_PROXY=1 node scripts/dachtest-fetch.mjs [anzahl] [seed]
import fs from 'node:fs';
import path from 'node:path';

const COUNT = Number(process.argv[2] ?? 10);
let seed = Number(process.argv[3] ?? Date.now() % 100000);
const OUT = path.resolve('dachtest');
const KEY = process.env.GOOGLE_MAPS_API_KEY;
const UA = 'Solarvergleich-Dortmund-Dachplaner/0.1';
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const g = (url) => fetch(KEY ? `${url}&key=${KEY}` : url, { headers: KEY ? {} : { 'X-Goog-Api-Key': 'proxy-ergaenzt' } });

async function randomAddress() {
  for (let i = 0; i < 40; i++) {
    // Wohngebiete Dortmund (grob), Innenstadt-Hochhäuser werden später aussortiert
    const lat = 51.47 + rnd() * 0.08, lon = 7.37 + rnd() * 0.2;
    await sleep(1100);
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lon}`, { headers: { 'User-Agent': UA } });
    const j = await r.json();
    const a = j.address ?? {};
    if (!a.house_number || !a.road || !/Dortmund/.test(a.city ?? a.town ?? '')) continue;
    if (!['building', 'place'].includes(j.category) && j.addresstype !== 'building') continue;
    return { label: `${a.road} ${a.house_number}, ${a.postcode} Dortmund`, lat: Number(j.lat), lon: Number(j.lon) };
  }
  throw new Error('keine Adresse gefunden');
}

async function solar(lat, lon) {
  const r = await g(`https://solar.googleapis.com/v1/buildingInsights:findClosest?location.latitude=${lat}&location.longitude=${lon}&requiredQuality=MEDIUM`);
  if (!r.ok) return { error: `${r.status} ${(await r.text()).slice(0, 200)}` };
  const j = await r.json();
  return {
    center: j.center, quality: j.imageryQuality, imageryDate: j.imageryDate,
    segments: (j.solarPotential?.roofSegmentStats ?? []).map((s) => ({
      pitchDeg: s.pitchDegrees, azimuthDeg: s.azimuthDegrees, areaM2: s.stats?.areaMeters2, groundAreaM2: s.stats?.groundAreaMeters2,
      heightM: s.planeHeightAtCenterMeters, center: s.center, box: s.boundingBox,
    })),
    maxPanels: j.solarPotential?.maxArrayPanelsCount, panel: { h: j.solarPotential?.panelHeightMeters, w: j.solarPotential?.panelWidthMeters, wp: j.solarPotential?.panelCapacityWatts },
  };
}

function bearing(a, b) {
  const t = (d) => (d * Math.PI) / 180;
  const y = Math.sin(t(b.lng - a.lng)) * Math.cos(t(b.lat));
  const x = Math.cos(t(a.lat)) * Math.sin(t(b.lat)) - Math.sin(t(a.lat)) * Math.cos(t(b.lat)) * Math.cos(t(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

async function save(url, file) {
  const r = await g(url);
  if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) return `${r.status} ${(await r.text()).slice(0, 150)}`;
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  return 'ok';
}

fs.mkdirSync(OUT, { recursive: true });
const done = [];
while (done.length < COUNT) {
  const addr = await randomAddress();
  const s = await solar(addr.lat, addr.lon);
  if (s.error) { console.log('Solar API:', s.error); if (/403|401/.test(s.error)) process.exit(1); continue; }
  if (!s.segments.length || s.segments.length > 12) continue; // kein Dach oder Großgebäude
  const c = { lat: s.center.latitude, lng: s.center.longitude };
  const dir = path.join(OUT, String(done.length + 1).padStart(2, '0'));
  fs.mkdirSync(dir, { recursive: true });
  const sat = await save(`https://maps.googleapis.com/maps/api/staticmap?center=${c.lat},${c.lng}&zoom=20&size=640x640&scale=2&maptype=satellite`, path.join(dir, 'satellit.png'));
  const meta = await (await g(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${c.lat},${c.lng}&radius=60&source=outdoor`)).json();
  let sv = 'kein Panorama';
  if (meta.status === 'OK') {
    const heading = bearing(meta.location, c).toFixed(0);
    sv = await save(`https://maps.googleapis.com/maps/api/streetview?size=640x640&location=${meta.location.lat},${meta.location.lng}&heading=${heading}&pitch=18&fov=75&source=outdoor`, path.join(dir, 'streetview.jpg'));
    meta.heading = Number(heading);
  }
  const info = { ...addr, buildingCenter: c, solar: s, streetview: { status: sv, pano: meta.location, date: meta.date, heading: meta.heading }, satellit: sat, mPerPx: (156543.03392 * Math.cos((c.lat * Math.PI) / 180)) / 2 ** 20 / 2 };
  fs.writeFileSync(path.join(dir, 'daten.json'), JSON.stringify(info, null, 2));
  console.log(dir, addr.label, `Segmente ${s.segments.length}`, `Satellit ${sat}`, `Street View ${sv}`);
  done.push(info);
}
