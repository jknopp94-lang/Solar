import { cues, getDay, repsLabel } from '../plan';
import { go } from '../router';
import { activeSession, bestWeight, getLog, previousLog, shouldIncrease, useSessions, useSettings } from '../storage';
import { fmtDate, fmtKg, fmtSets } from '../format';
import type { RestTimer } from '../timer';
import type { DayId } from '../types';
import { updateSet } from '../workout';
import { NotFound } from './DayView';
import { Header } from './Header';
import { SetRow } from './SetRow';
import { Sketch } from './Sketch';

export function ExerciseView({ dayId, exId, timer }: { dayId: string; exId: string; timer: RestTimer }) {
  const day = getDay(dayId);
  const sessions = useSessions();
  const settings = useSettings();
  const ex = day?.exercises.find((e) => e.id === exId);
  if (!day || !ex) return <NotFound />;

  const active = activeSession(sessions);
  const current = active?.dayId === dayId ? active : undefined;
  const log = getLog(current, ex);
  const prev = previousLog(sessions, ex.id, current?.id);
  const best = bestWeight(sessions, ex.id);
  const idx = day.exercises.findIndex((e) => e.id === ex.id);
  const next = day.exercises[idx + 1];
  const allDone = log.sets.slice(0, ex.sets).every((s) => s.done);
  const upNow = shouldIncrease(ex, log);
  const upPrev = !current?.exercises.some((e) => e.exerciseId === ex.id && e.sets.some((s) => s.done)) && shouldIncrease(ex, prev?.log);
  const repsHint = ex.repsMax != null ? `${ex.repsMin}–${ex.repsMax}` : 'Wdh';

  return (
    <main className="page">
      <Header title={ex.name} sub={`${day.title} · Übung ${idx + 1}/${day.exercises.length}`} backTo={`day/${dayId}`} />

      <figure className="hero-sketch">
        <Sketch id={ex.id} large label={ex.name} />
      </figure>

      <div className="meta">
        <span className="chip">{ex.sets} Sätze</span>
        <span className="chip">{repsLabel(ex)}</span>
        <span className="chip muscle">{ex.target}</span>
      </div>

      {(upNow || upPrev) && (
        <div className="notice up" role="status">
          <strong>↑ Gewicht erhöhen</strong>
          <span>
            {upNow ? 'Alle Sätze mit' : 'Letztes Mal alle Sätze mit'} {ex.repsMax} Wdh. geschafft – {upNow ? 'nächstes Mal' : 'heute'} etwas mehr Gewicht nehmen.
          </span>
        </div>
      )}

      <section className="card sets" aria-labelledby="sets-h">
        <div className="sets-head">
          <h2 id="sets-h">Sätze</h2>
          <span className="muted small">{prev ? `Letztes Mal (${fmtDate(prev.session.startedAt)}): ${fmtSets(prev.log.sets)}` : 'Noch keine Werte vom letzten Mal'}</span>
        </div>
        {log.sets.slice(0, ex.sets).map((s, i) => (
          <SetRow
            key={`${ex.id}-${i}`}
            index={i}
            set={s}
            prev={prev?.log.sets[i]}
            repsHint={repsHint}
            onChange={(v) => updateSet(dayId as DayId, ex, i, v)}
            onDone={(v) => {
              updateSet(dayId as DayId, ex, i, v);
              timer.start(settings.restSeconds);
            }}
          />
        ))}
        {best != null && <p className="muted small best">Bestes Gewicht bisher: {fmtKg(best)}</p>}
      </section>

      {cues[ex.id] && (
        <section className="card" aria-labelledby="cues-h">
          <h2 id="cues-h">Technik</h2>
          <ul className="cues">
            {cues[ex.id].map((c) => <li key={c}>{c}</li>)}
          </ul>
        </section>
      )}

      <div className="actions">
        {next ? (
          <button className={`btn block ${allDone ? 'primary' : ''}`} onClick={() => go(`day/${dayId}/ex/${next.id}`, true)}>
            Weiter: {next.name} ›
          </button>
        ) : (
          <button className={`btn block ${allDone ? 'primary' : ''}`} onClick={() => go(`day/${dayId}`, true)}>
            Zur Übersicht
          </button>
        )}
      </div>
    </main>
  );
}
