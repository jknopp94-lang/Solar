import { useEffect, type ReactNode } from 'react';
import { getExercise, plan, repsLabel } from '../plan';
import { go } from '../router';
import { activeSession, getLog, previousLog, shouldIncrease, useSessions } from '../storage';
import { fmtAgo, fmtSummary } from '../format';
import type { Exercise, Session } from '../types';
import { addToPlan, doneCapped, doneCount, finishSession, removeFromPlan, sessionPlan, setPlan } from '../workout';
import { Sketch } from './Sketch';
import { Sortable } from './Sortable';

export function Today() {
  const sessions = useSessions();
  const active = activeSession(sessions);
  const today = sessionPlan(active);
  const todayEx = today.map(getExercise).filter(Boolean) as Exercise[];
  const total = todayEx.reduce((n, e) => n + e.sets, 0);
  const done = todayEx.reduce((n, e) => n + doneCapped(active, e), 0);

  useWakeLock(done > 0);

  const finish = () => {
    if (!active) return;
    if (done === 0) {
      if (confirm('Noch kein Satz erledigt. Heutige Auswahl verwerfen?')) finishSession(active.id);
      return;
    }
    if (done < total && !confirm(`Erst ${done} von ${total} Sätzen erledigt. Training trotzdem beenden?`)) return;
    finishSession(active.id);
    go('history');
  };

  const remove = (ex: Exercise) => {
    if (doneCount(active, ex) > 0 && !confirm(`${ex.name} hat heute schon erledigte Sätze. Trotzdem entfernen? Die Sätze werden gelöscht.`)) return;
    removeFromPlan(ex.id);
  };

  return (
    <main className="page">
      <header className="hero">
        <h1>Heute</h1>
        <p>
          {todayEx.length
            ? `${todayEx.length} ${todayEx.length === 1 ? 'Übung' : 'Übungen'} · ${done} von ${total} Sätzen`
            : 'Wähle mit + die Übungen für heute aus.'}
        </p>
        {total > 0 && <span className="progress"><span style={{ width: `${(done / total) * 100}%` }} /></span>}
      </header>

      <section aria-label="Heutige Übungen">
        {todayEx.length ? (
          <Sortable
            items={today}
            onReorder={setPlan}
            render={(id, handle, dragging) => {
              const ex = getExercise(id)!;
              return (
                <ExerciseCard
                  ex={ex}
                  sessions={sessions}
                  active={active}
                  inToday
                  dragging={dragging}
                  handle={
                    <button className="drag-handle" aria-label={`${ex.name} verschieben`} {...handle}>
                      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                    </button>
                  }
                  action={<button className="mini-btn remove" onClick={() => remove(ex)} aria-label={`${ex.name} aus heute entfernen`}>−</button>}
                />
              );
            }}
          />
        ) : (
          <div className="empty">Noch nichts geplant. Tippe unten bei einer Übung auf <b>+</b> oder füge mit <b>Alle +</b> einen ganzen Tag hinzu.</div>
        )}
        {todayEx.length > 0 && (
          <div className="actions">
            <button className={`btn block ${done ? 'primary' : ''}`} onClick={finish}>
              {done ? 'Training beenden' : 'Auswahl verwerfen'}
            </button>
          </div>
        )}
      </section>

      <h2 className="section-h big">Nicht heute</h2>
      {plan.days.map((d) => {
        const rest = d.exercises.filter((e) => !today.includes(e.id));
        if (!rest.length) return null;
        const lastDates = d.exercises.map((e) => previousLog(sessions, e.id, active?.id)?.session.startedAt).filter(Boolean) as string[];
        const last = lastDates.sort().pop();
        return (
          <section key={d.id} className="group" aria-label={d.title}>
            <div className="group-head">
              <div>
                <h3>{d.title}</h3>
                <span className="muted small">{last ? `zuletzt ${fmtAgo(last)}` : 'noch nie'}</span>
              </div>
              <button className="btn small" onClick={() => addToPlan(rest.map((e) => e.id))}>Alle +</button>
            </div>
            <ul className="ex-list">
              {rest.map((ex) => (
                <li key={ex.id}>
                  <ExerciseCard
                    ex={ex}
                    sessions={sessions}
                    active={active}
                    action={<button className="mini-btn add" onClick={() => addToPlan([ex.id])} aria-label={`${ex.name} zu heute hinzufügen`}>+</button>}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <nav className="link-row">
        <button className="btn" onClick={() => go('history')}>Verlauf</button>
        <button className="btn" onClick={() => go('settings')}>Einstellungen</button>
      </nav>
    </main>
  );
}

type CardProps = {
  ex: Exercise;
  sessions: Session[];
  active: Session | undefined;
  inToday?: boolean;
  dragging?: boolean;
  handle?: ReactNode;
  action: ReactNode;
};

function ExerciseCard({ ex, sessions, active, inToday, dragging, handle, action }: CardProps) {
  const prev = previousLog(sessions, ex.id, active?.id);
  const n = inToday ? doneCount(active, ex) : 0;
  const complete = inToday && n >= ex.sets;
  const up = inToday ? shouldIncrease(ex, getLog(active, ex)) || (n === 0 && shouldIncrease(ex, prev?.log)) : shouldIncrease(ex, prev?.log);

  return (
    <div className={`card ex-card ${complete ? 'complete' : ''} ${dragging ? 'lifted' : ''} ${inToday ? 'today' : ''}`}>
      {handle}
      <button className="ex-open" onClick={() => go(`ex/${ex.id}`)}>
        <Sketch id={ex.id} label={ex.name} className="thumb" />
        <span className="ex-card-text">
          <strong>{ex.name}</strong>
          <span className="muted small">{ex.sets} × {repsLabel(ex)}</span>
          <span className="last small">
            {prev ? (
              <>
                <b>{fmtAgo(prev.session.startedAt)}</b> · {fmtSummary(prev.log.sets)}
              </>
            ) : (
              'noch nie gemacht'
            )}
          </span>
          {up && <span className="badge up">↑ Gewicht erhöhen</span>}
        </span>
        {inToday && (
          <span className={`count ${complete ? 'full' : ''}`} aria-label={`${n} von ${ex.sets} Sätzen`}>
            {!complete ? `${n}/${ex.sets}` : n > ex.sets ? `✓+${n - ex.sets}` : '✓'}
          </span>
        )}
      </button>
      {action}
    </div>
  );
}

/** Hält den Bildschirm während des Trainings an (wo unterstützt). */
export function useWakeLock(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const request = () => {
      if (document.visibilityState === 'visible') nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      void lock?.release().catch(() => {});
    };
  }, [enabled]);
}
