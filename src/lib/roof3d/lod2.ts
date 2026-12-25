import 'server-only';
import type { Building } from './geometry';

/**
 * Lädt das LoD2-Gebäude am Punkt (e, n) aus dem OGC-API-Dienst der Geobasis NRW.
 * Platzhalter: Die Anbindung folgt, sobald der Dienst aus der Entwicklungsumgebung erreichbar ist.
 */
export async function loadLod2Building(_e: number, _n: number): Promise<Building | null> {
  return null;
}
