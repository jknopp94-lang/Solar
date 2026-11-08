export const eur = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const num = (n: number, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d });
/** SQLite speichert UTC ohne Zeitzone ('YYYY-MM-DD HH:MM:SS'). */
export function dateTime(s: string): string {
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
  return d.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });
}
