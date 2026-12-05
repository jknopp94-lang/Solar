import type { SetLog } from './types';

export const fmtKg = (n: number | null | undefined) =>
  n == null ? '–' : `${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })} kg`;

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function fmtDuration(fromIso: string, toIso: string) {
  const min = Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** z. B. "20 kg × 10 · 20 kg × 9" */
export function fmtSets(sets: SetLog[]) {
  const done = sets.filter((s) => s.done);
  if (!done.length) return '–';
  return done
    .map((s) => [s.weightKg != null ? fmtKg(s.weightKg) : null, s.reps != null ? `× ${s.reps}` : null].filter(Boolean).join(' ') || '✓')
    .join(' · ');
}

/** "heute", "gestern", "vor 3 Tagen" – nach Kalendertagen. */
export function fmtAgo(iso: string) {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(new Date()) - start(d)) / 86400000);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  return `vor ${days} Tagen`;
}

/** Kurzform, z. B. "3 Sätze · 20 kg × 10/9/8" */
export function fmtSummary(sets: SetLog[]) {
  const done = sets.filter((s) => s.done);
  if (!done.length) return '';
  const n = `${done.length} ${done.length === 1 ? 'Satz' : 'Sätze'}`;
  const weights = [...new Set(done.map((s) => s.weightKg))];
  const reps = done.map((s) => s.reps ?? '–').join('/');
  if (weights.length === 1) {
    const w = weights[0];
    return w != null ? `${n} · ${fmtKg(w)} × ${reps}` : `${n} · ${reps} Wdh.`;
  }
  return `${n} · ` + done.map((s) => `${s.weightKg ?? '–'}×${s.reps ?? '–'}`).join(' · ') + ' kg';
}
