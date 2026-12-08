import { cues, getDay, getExercise, repsLabel } from '../plan';
import { go } from '../router';
import { activeSession, bestWeight, getLog, previousLog, shouldIncrease, useSessions, useSettings } from '../storage';
import { fmtAgo, fmtDate, fmtKg, fmtSummary } from '../format';
import type { RestTimer } from '../timer';
import { addSet, addToPlan, removeLastSet, sessionPlan, updateSet } from '../workout';
import { Header } from './Header';
import { NotFound } from './NotFound';
import { SetRow } from './SetRow';
import { Sketch } from './Sketch';
import { useWakeLock } from './Today';

export function ExerciseView({ exId, timer }: { exId: string; timer: RestTimer }) {
  const sessions = useSessions();
  const settings = useSettings();
  const ex = getExercise(exId);
  useWakeLock();
  if (!ex) return <NotFound />;

  const active = activeSession(sessions);
  const today = sessionPlan(active);
  const inToday = today.includes(ex.id);
  const log = getLog(active, ex);
  const prev = previousLog(sessions, ex.id, active?.id);
  const best = bestWeight(sessions, ex.id);
  const idx = today.indexOf(ex.id);
  const next = idx >= 0 ? getExercise(today[idx + 1] ?? '') : undefined;
  const allDone = log.sets.slice(0, ex.sets).every((s) => s.done);
  const upNow = shouldIncrease(ex, log);
  const upPrev = !log.sets.some((s) => s.done) && shouldIncrease(ex, prev?.log);
  const repsHint = ex.repsMax != null ? `${ex.repsMin}–${ex.repsMax}` : 'Wdh';
  const sub = inToday ? `Heute · Übung ${idx + 1}/${today.length}` : getDay(ex.dayId)?.title;

  return (
    <main className="page">
      <Header title={ex.name} sub={sub} backTo="" />

      <figure className="hero-sketch">
        <Sketch id={ex.id} large label={ex.name} />
      </figure>

      <div className="meta">
        <span className="chip">{ex.sets} Sätze</span>
        <span className="chip">{repsLabel(ex)}</span>
        <span className="chip muscle">{ex.target}</span>
      </div>

      {!inToday && (
        <button className="btn block add-today" onClick={() => addToPlan([ex.id])}>+ Zu heute hinzufügen</button>
      )}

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
          <span className="muted small">
            {prev ? `Zuletzt ${fmtAgo(prev.session.startedAt)} (${fmtDate(prev.session.startedAt)}): ${fmtSummary(prev.log.sets)}` : 'Noch keine Werte vom letzten Mal'}
          </span>
        </div>
        {log.sets.map((s, i) => (
          <SetRow
            key={`${ex.id}-${i}`}
            index={i}
            set={s}
            extra={i >= ex.sets}
            prev={prev?.log.sets[i] ?? (i > 0 ? log.sets[i - 1] : undefined)}
            repsHint={repsHint}
            onChange={(v) => updateSet(ex, i, v)}
            onDone={(v) => {
              updateSet(ex, i, v);
              timer.start(settings.restSeconds);
            }}
          />
        ))}
        <div className="set-tools">
          <button className="btn small" onClick={() => addSet(ex)}>+ Satz</button>
          {log.sets.length > ex.sets && (
            <button
              className="btn small"
              onClick={() => {
                const last = log.sets[log.sets.length - 1];
                if (last.done && !confirm('Den letzten Zusatzsatz mit seinen Werten löschen?')) return;
                removeLastSet(ex);
              }}
            >
              − Satz
            </button>
          )}
        </div>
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
          <button className={`btn block ${allDone ? 'primary' : ''}`} onClick={() => go(`ex/${next.id}`, true)}>
            Weiter: {next.name} ›
          </button>
        ) : (
          <button className={`btn block ${allDone ? 'primary' : ''}`} onClick={() => go('', true)}>
            Zur Übersicht
          </button>
        )}
      </div>
    </main>
  );
}
