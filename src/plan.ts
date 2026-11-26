import planJson from './data/plan.json';
import cuesJson from './data/cues.json';
import type { Day, DayId, Exercise, Plan } from './types';

export const plan = planJson as Plan;
export const cues = cuesJson as Record<string, string[]>;

export const getDay = (id: string): Day | undefined => plan.days.find((d) => d.id === id);

export const allExercises: (Exercise & { dayId: DayId })[] = plan.days.flatMap((d) =>
  d.exercises.map((e) => ({ ...e, dayId: d.id })),
);

export const getExercise = (id: string) => allExercises.find((e) => e.id === id);

export function repsLabel(ex: Exercise): string {
  if (ex.toFailure) return 'bis Muskelversagen';
  if (ex.repsMin == null || ex.repsMax == null) return 'freie Wdh.';
  return `${ex.repsMin}–${ex.repsMax} Wdh.`;
}

export function nextDayId(last: DayId | undefined): DayId {
  if (!last) return plan.days[0].id;
  const i = plan.days.findIndex((d) => d.id === last);
  return plan.days[(i + 1) % plan.days.length].id;
}
