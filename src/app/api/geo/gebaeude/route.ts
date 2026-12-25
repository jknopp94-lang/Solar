import { NextResponse } from 'next/server';
import { inNrw } from '@/lib/roof3d/geoServices';
import { loadLod2Building } from '@/lib/roof3d/lod2';

// 3D-Gebäudemodell (LoD2, Geobasis NRW) für den Punkt e/n (UTM 32).
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const e = Number(sp.get('e'));
  const n = Number(sp.get('n'));
  if (!Number.isFinite(e) || !Number.isFinite(n)) return NextResponse.json({ error: 'Ungültige Koordinaten.' }, { status: 400 });
  if (!inNrw(e, n)) return NextResponse.json({ error: 'Das 3D-Gebäudemodell gibt es derzeit nur für NRW.' }, { status: 404 });
  try {
    const building = await loadLod2Building(e, n);
    if (!building) return NextResponse.json({ error: 'An dieser Stelle wurde kein Gebäude im 3D-Modell gefunden.' }, { status: 404 });
    return NextResponse.json({ building, source: 'Geobasis NRW, 3D-Gebäudemodell LoD2 (dl-de/zero-2-0)' });
  } catch (err) {
    console.error('[lod2]', err);
    return NextResponse.json({ error: 'Das 3D-Gebäudemodell ist gerade nicht erreichbar.' }, { status: 502 });
  }
}
