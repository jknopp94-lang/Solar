import { useSyncExternalStore } from 'react';
import type { DayId, ExerciseLog, Session, SetLog, Settings } from './types';
import type { Exercise } from './types';

const SESSIONS_KEY = 'trainingsplan.sessions';
const SETTINGS_KEY = 'trainingsplan.settings';
const DEFAULT_SETTINGS: Settings = { restSeconds: 90 };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Speicher voll oder blockiert */
  }
}

// ---- kleiner Store mit useSyncExternalStore ----
let sessions: Session[] = read<Session[]>(SESSIONS_KEY, []);
let settings: Settings = { ...DEFAULT_SETTINGS, ...read<Partial<Settings>>(SETTINGS_KEY, {}) };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

window.addEventListener('storage', (e) => {
  if (e.key === SESSIONS_KEY) sessions = read(SESSIONS_KEY, []);
  if (e.key === SETTINGS_KEY) settings = { ...DEFAULT_SETTINGS, ...read(SETTINGS_KEY, {}) };
  emit();
});

export const useSessions = () => useSyncExternalStore(subscribe, () => sessions);
export const useSettings = () => useSyncExternalStore(subscribe, () => settings);
export const getSessions = () => sessions;

export function setSessions(next: Session[]) {
  sessions = next;
  write(SESSIONS_KEY, next);
  emit();
}

export function updateSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  write(SETTINGS_KEY, settings);
  emit();
}

// ---- Session-Helfer ----
const byStartDesc = (a: Session, b: Session) => b.startedAt.localeCompare(a.startedAt);

export const activeSession = (list: Session[]) => [...list].filter((s) => !s.finishedAt).sort(byStartDesc)[0];

export const lastSession = (list: Session[]) => [...list].sort(byStartDesc)[0];

export function newSession(dayId: DayId): Session {
  const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now());
  return { id, dayId, startedAt: new Date().toISOString(), exercises: [] };
}

export function upsertSession(s: Session) {
  const exists = sessions.some((x) => x.id === s.id);
  setSessions(exists ? sessions.map((x) => (x.id === s.id ? s : x)) : [...sessions, s]);
}

export function deleteSession(id: string) {
  setSessions(sessions.filter((s) => s.id !== id));
}

export const emptySets = (n: number): SetLog[] =>
  Array.from({ length: n }, () => ({ weightKg: null, reps: null, done: false }));

export function getLog(s: Session | undefined, ex: Exercise): ExerciseLog {
  const found = s?.exercises.find((e) => e.exerciseId === ex.id);
  if (!found) return { exerciseId: ex.id, sets: emptySets(ex.sets) };
  if (found.sets.length >= ex.sets) return found;
  return { ...found, sets: [...found.sets, ...emptySets(ex.sets - found.sets.length)] };
}

const hasData = (l: ExerciseLog) => l.sets.some((s) => s.done && (s.weightKg != null || s.reps != null));

/** Letzter geloggter Stand einer Übung, ohne die angegebene Session. */
export function previousLog(list: Session[], exerciseId: string, excludeId?: string) {
  const sorted = [...list].filter((s) => s.id !== excludeId).sort(byStartDesc);
  for (const s of sorted) {
    const log = s.exercises.find((e) => e.exerciseId === exerciseId);
    if (log && hasData(log)) return { session: s, log };
  }
  return undefined;
}

export function bestWeight(list: Session[], exerciseId: string): number | null {
  let best: number | null = null;
  for (const s of list)
    for (const e of s.exercises)
      if (e.exerciseId === exerciseId)
        for (const set of e.sets)
          if (set.done && set.weightKg != null && (best == null || set.weightKg > best)) best = set.weightKg;
  return best;
}

/** Alle Sätze erledigt und überall die obere Wdh.-Grenze erreicht. */
export function shouldIncrease(ex: Exercise, log: ExerciseLog | undefined): boolean {
  if (!log || ex.repsMax == null) return false;
  const sets = log.sets.slice(0, ex.sets);
  return sets.length >= ex.sets && sets.every((s) => s.done && s.reps != null && s.reps >= ex.repsMax!);
}

export function exportData(): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), sessions, settings }, null, 2);
}

export function importData(json: string) {
  const data = JSON.parse(json);
  if (!Array.isArray(data.sessions)) throw new Error('Ungültige Datei');
  setSessions(data.sessions);
  if (data.settings) updateSettings(data.settings);
}
