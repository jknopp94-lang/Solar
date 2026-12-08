import { useEffect, useState } from 'react';
import type { SetLog } from '../types';

type Props = {
  index: number;
  set: SetLog;
  extra?: boolean;
  prev?: SetLog;
  repsHint: string;
  onChange: (s: SetLog) => void;
  onDone: (s: SetLog) => void;
};

const parse = (v: string): number | null => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const show = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));

export function SetRow({ index, set, extra, prev, repsHint, onChange, onDone }: Props) {
  // lokaler Text, damit "22," beim Tippen nicht verloren geht
  const [w, setW] = useState(show(set.weightKg));
  const [r, setR] = useState(show(set.reps));
  useEffect(() => setW(show(set.weightKg)), [set.weightKg]);
  useEffect(() => setR(show(set.reps)), [set.reps]);

  const toggle = () => {
    if (set.done) return onChange({ ...set, done: false });
    const next: SetLog = {
      weightKg: parse(w) ?? prev?.weightKg ?? null,
      reps: parse(r) ?? prev?.reps ?? null,
      done: true,
    };
    onDone(next);
  };

  return (
    <div className={`set-row ${set.done ? 'is-done' : ''} ${extra ? 'is-extra' : ''}`}>
      <span className="set-no" title={extra ? 'Zusatzsatz' : undefined}>{index + 1}{extra && <sup>+</sup>}</span>
      <label className="field">
        <span className="sr-only">Satz {index + 1} Gewicht in kg</span>
        <input
          inputMode="decimal"
          enterKeyHint="next"
          placeholder={prev?.weightKg != null ? show(prev.weightKg) : '–'}
          value={w}
          onChange={(e) => setW(e.target.value)}
          onBlur={() => parse(w) !== set.weightKg && onChange({ ...set, weightKg: parse(w) })}
        />
        <span className="unit">kg</span>
      </label>
      <label className="field">
        <span className="sr-only">Satz {index + 1} Wiederholungen</span>
        <input
          inputMode="numeric"
          enterKeyHint="done"
          placeholder={prev?.reps != null ? show(prev.reps) : repsHint}
          value={r}
          onChange={(e) => setR(e.target.value)}
          onBlur={() => parse(r) !== set.reps && onChange({ ...set, reps: parse(r) })}
        />
        <span className="unit">Wdh</span>
      </label>
      <button
        className={`check ${set.done ? 'on' : ''}`}
        onClick={toggle}
        aria-pressed={set.done}
        aria-label={set.done ? `Satz ${index + 1} als offen markieren` : `Satz ${index + 1} abhaken`}
      >
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </div>
  );
}
