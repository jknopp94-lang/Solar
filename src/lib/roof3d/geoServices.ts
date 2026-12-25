import 'server-only';

/** Gemeinsame Einstellungen für externe Geodienste. */
export const USER_AGENT = 'Solarvergleich-Dortmund-Dachplaner/0.1';

/** Grob: Ausdehnung von NRW in UTM 32 – schützt die Proxys vor Missbrauch für andere Zwecke. */
export function inNrw(e: number, n: number): boolean {
  return e > 270000 && e < 540000 && n > 5560000 && n < 5850000;
}

/** Kleiner In-Memory-Cache mit Ablaufzeit (reicht für einen einzelnen Server). */
export class TtlCache<V> {
  private map = new Map<string, { v: V; exp: number }>();
  constructor(private ttlMs: number, private max = 200) {}
  get(k: string): V | undefined {
    const hit = this.map.get(k);
    if (!hit) return undefined;
    if (hit.exp < Date.now()) {
      this.map.delete(k);
      return undefined;
    }
    return hit.v;
  }
  set(k: string, v: V) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value as string);
    this.map.set(k, { v, exp: Date.now() + this.ttlMs });
  }
}

export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 15000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, headers: { 'user-agent': USER_AGENT, ...(init.headers ?? {}) } });
  } finally {
    clearTimeout(t);
  }
}
