import { NextResponse } from 'next/server';
import { fetchWithTimeout, TtlCache } from '@/lib/roof3d/geoServices';
import { toUtm32 } from '@/lib/roof3d/utm';

// Adresssuche über OpenStreetMap Nominatim (Nutzungsrichtlinie: wenige Anfragen, eigener User-Agent).
// Für den Livebetrieb mit vielen Nutzern einen eigenen Geocoder bzw. kommerziellen Dienst verwenden.
const cache = new TtlCache<unknown>(24 * 3600_000);

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 200) ?? '';
  if (q.length < 3) return NextResponse.json({ error: 'Bitte eine Adresse eingeben.' }, { status: 400 });
  const key = q.toLowerCase();
  const cached = cache.get(key);
  if (cached) return NextResponse.json(cached);

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=de&addressdetails=1&limit=5&q=${encodeURIComponent(q)}`;
  try {
    const res = await fetchWithTimeout(url, { headers: { 'accept-language': 'de' } });
    if (!res.ok) throw new Error(String(res.status));
    const rows = (await res.json()) as { lat: string; lon: string; display_name: string; address?: Record<string, string> }[];
    const results = rows.map((r) => {
      const a = r.address ?? {};
      const street = [a.road, a.house_number].filter(Boolean).join(' ');
      const city = [a.postcode, a.city ?? a.town ?? a.village ?? a.municipality].filter(Boolean).join(' ');
      const lat = Number(r.lat);
      const lon = Number(r.lon);
      return { label: street && city ? `${street}, ${city}` : r.display_name, lat, lon, ...toUtm32(lat, lon) };
    });
    // Gleiche Adressen (z. B. Gebäude und Eingang) nur einmal anzeigen
    const seen = new Set<string>();
    const body = { results: results.filter((r) => (seen.has(r.label) ? false : (seen.add(r.label), true))) };
    cache.set(key, body);
    return NextResponse.json(body);
  } catch {
    return NextResponse.json({ error: 'Die Adresssuche ist gerade nicht erreichbar.' }, { status: 502 });
  }
}
