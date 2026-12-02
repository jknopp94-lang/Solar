import { activeSession, getLog, getSessions, newSession, setSessions } from './storage';
import type { DayId, Exercise, Session, SetLog } from './types';

const hasAnyData = (s: Session) => s.exercises.some((e) => e.sets.some((x) => x.done || x.weightKg != null || x.reps != null));

/** Liefert die laufende Session für den Tag; legt sie bei Bedarf an. Eine offene Session eines anderen Tages wird beendet. */
function ensureSession(dayId: DayId): Session {
  const list = getSessions();
  const active = activeSession(list);
  if (active?.dayId === dayId) return active;
  let next = list;
  if (active) {
    next = hasAnyData(active)
      ? list.map((s) => (s.id === active.id ? { ...s, finishedAt: new Date().toISOString() } : s))
      : list.filter((s) => s.id !== active.id);
  }
  const created = newSession(dayId);
  setSessions([...next, created]);
  return created;
}

export function updateSet(dayId: DayId, ex: Exercise, index: number, value: SetLog) {
  const session = ensureSession(dayId);
  const log = getLog(session, ex);
  const sets = log.sets.map((s, i) => (i === index ? value : s));
  const exercises = session.exercises.some((e) => e.exerciseId === ex.id)
    ? session.exercises.map((e) => (e.exerciseId === ex.id ? { ...e, sets } : e))
    : [...session.exercises, { exerciseId: ex.id, sets }];
  const updated = { ...session, exercises };
  setSessions(getSessions().map((s) => (s.id === session.id ? updated : s)));
}

export function finishSession(id: string) {
  const list = getSessions();
  const s = list.find((x) => x.id === id);
  if (!s) return;
  if (!hasAnyData(s)) setSessions(list.filter((x) => x.id !== id));
  else setSessions(list.map((x) => (x.id === id ? { ...x, finishedAt: new Date().toISOString() } : x)));
}

export const doneCount = (s: Session | undefined, ex: Exercise) => getLog(s, ex).sets.slice(0, ex.sets).filter((x) => x.done).length;
