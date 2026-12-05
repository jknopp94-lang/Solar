export type DayId = 'day1' | 'day2' | 'day3';

export type Exercise = {
  id: string;
  name: string;
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  toFailure?: boolean;
  target: string;
  animated?: boolean;
};

export type Day = { id: DayId; title: string; exercises: Exercise[] };
export type Plan = { name: string; days: Day[] };

export type SetLog = { weightKg: number | null; reps: number | null; done: boolean };
export type ExerciseLog = { exerciseId: string; sets: SetLog[] };
export type Session = {
  id: string;
  /** Nur bei alten Einheiten (vor der freien Auswahl) gesetzt. */
  dayId?: DayId;
  /** Heute geplante Übungen in Reihenfolge. */
  plan?: string[];
  startedAt: string;
  finishedAt?: string;
  exercises: ExerciseLog[];
};

export type Settings = { restSeconds: number };
