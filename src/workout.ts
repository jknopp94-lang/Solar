import { allExercises, getDay } from './plan';
import { activeSession, getLog, getSessions, newSession, setSessions } from './storage';
import type { Exercise, Session, SetLog } from './types';

const hasAnyData = (s: Session) => s.exercises.some((e) => e.sets.some((x) => x.done));

/** Geplante Übungen einer Session (alte Einheiten: alle Übungen ihres Tages). */
export function sessionPlan(s: Session | undefined): string[] {
  if (!s) return [];
  const base = s.plan ?? getDay(s.dayId ?? '')?.exercises.map((e) => e.id) ?? [];
  const logged = s.exercises.filter((e) => e.sets.some((x) => x.done) && !base.includes(e.exerciseId)).map((e) => e.exerciseId);
  return [...base, ...logged];
}

function save(s: Session) {
  const list = getSessions();
  setSessions(list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s]);
}

/** Laufende Session oder eine neue. */
function ensureSession(): Session {
  return activeSession(getSessions()) ?? newSession();
}

export function setPlan(ids: string[]) {
  const s = ensureSession();
  save({ ...s, plan: ids });
}

export function addToPlan(ids: string[]) {
  const s = ensureSession();
  const cur = sessionPlan(s);
  save({ ...s, plan: [...cur, ...ids.filter((id) => !cur.includes(id))] });
}

export function removeFromPlan(id: string) {
  const s = activeSession(getSessions());
  if (!s) return;
  const plan = sessionPlan(s).filter((x) => x !== id);
  const exercises = s.exercises.filter((e) => e.exerciseId !== id);
  if (!plan.length && !hasAnyData({ ...s, exercises })) return setSessions(getSessions().filter((x) => x.id !== s.id));
  save({ ...s, plan, exercises });
}

export function updateSet(ex: Exercise, index: number, value: SetLog) {
  const s = ensureSession();
  const plan = sessionPlan(s);
  const log = getLog(s, ex);
  const sets = log.sets.map((x, i) => (i === index ? value : x));
  const exercises = s.exercises.some((e) => e.exerciseId === ex.id)
    ? s.exercises.map((e) => (e.exerciseId === ex.id ? { ...e, sets } : e))
    : [...s.exercises, { exerciseId: ex.id, sets }];
  save({ ...s, plan: plan.includes(ex.id) ? plan : [...plan, ex.id], exercises });
}

export function finishSession(id: string) {
  const list = getSessions();
  const s = list.find((x) => x.id === id);
  if (!s) return;
  if (!hasAnyData(s)) setSessions(list.filter((x) => x.id !== id));
  else setSessions(list.map((x) => (x.id === id ? { ...x, finishedAt: new Date().toISOString() } : x)));
}

/** Vergessene Sessions (älter als 12 h) automatisch abschließen. */
export function closeStaleSession() {
  const s = activeSession(getSessions());
  if (!s) return;
  const lastTouch = new Date(s.startedAt).getTime();
  if (Date.now() - lastTouch < 12 * 3600_000) return;
  if (!hasAnyData(s)) return setSessions(getSessions().filter((x) => x.id !== s.id));
  setSessions(getSessions().map((x) => (x.id === s.id ? { ...x, finishedAt: new Date(lastTouch + 90 * 60_000).toISOString() } : x)));
}

export const doneCount = (s: Session | undefined, ex: Exercise) => getLog(s, ex).sets.slice(0, ex.sets).filter((x) => x.done).length;

/** Titel einer Einheit, z. B. "Antefokus + Legs". */
export function sessionTitle(s: Session): string {
  if (s.dayId && !s.plan) return getDay(s.dayId)?.title ?? 'Training';
  const ids = sessionPlan(s).filter((id) => s.exercises.some((e) => e.exerciseId === id && e.sets.some((x) => x.done)));
  const days = [...new Set(ids.map((id) => dayOf(id)).filter(Boolean))] as string[];
  return days.length ? days.join(' + ') : 'Training';
}

const dayOf = (exId: string) => {
  const d = getDay(allExercises.find((e) => e.id === exId)?.dayId ?? '');
  return d?.title.split('·').pop()?.trim();
};
