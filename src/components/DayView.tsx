import { useEffect } from 'react';
import { getDay, repsLabel } from '../plan';
import { go } from '../router';
import { activeSession, getLog, previousLog, shouldIncrease, useSessions } from '../storage';
import { doneCount, finishSession } from '../workout';
import { Header } from './Header';
import { Sketch } from './Sketch';

export function DayView({ dayId }: { dayId: string }) {
  const day = getDay(dayId);
  const sessions = useSessions();
  const active = activeSession(sessions);
  const current = active?.dayId === dayId ? active : undefined;

  useWakeLock();

  if (!day) return <NotFound />;
  const total = day.exercises.reduce((n, e) => n + e.sets, 0);
  const done = day.exercises.reduce((n, e) => n + doneCount(current, e), 0);

  const finish = () => {
    if (!current) return go('', true);
    if (done < total && !confirm(`Erst ${done} von ${total} Sätzen erledigt. Training trotzdem beenden?`)) return;
    finishSession(current.id);
    go('history', true);
  };

  return (
    <main className="page">
      <Header title={day.title} sub={current ? `${done} von ${total} Sätzen` : `${day.exercises.length} Übungen · ${total} Sätze`} backTo="" />
      {current && <span className="progress top-progress"><span style={{ width: `${(done / total) * 100}%` }} /></span>}

      <ul className="ex-list">
        {day.exercises.map((ex) => {
          const n = doneCount(current, ex);
          const prev = previousLog(sessions, ex.id, current?.id);
          const up = shouldIncrease(ex, current ? getLog(current, ex) : undefined) || (n === 0 && shouldIncrease(ex, prev?.log));
          return (
            <li key={ex.id}>
              <button className={`card ex-card ${n >= ex.sets ? 'complete' : ''}`} onClick={() => go(`day/${dayId}/ex/${ex.id}`)}>
                <Sketch id={ex.id} label={ex.name} className="thumb" />
                <div className="ex-card-text">
                  <strong>{ex.name}</strong>
                  <span className="muted">{ex.sets} × {repsLabel(ex)}</span>
                  <span className="muted small">{ex.target}</span>
                  {up && <span className="badge up">↑ Gewicht erhöhen</span>}
                </div>
                <span className={`count ${n >= ex.sets ? 'full' : ''}`} aria-label={`${n} von ${ex.sets} Sätzen`}>
                  {n >= ex.sets ? '✓' : `${n}/${ex.sets}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="actions">
        {current ? (
          <button className="btn primary block" onClick={finish}>Training beenden</button>
        ) : (
          <button className="btn primary block" onClick={() => go(`day/${dayId}/ex/${day.exercises[0].id}`)}>Mit erster Übung starten</button>
        )}
      </div>
    </main>
  );
}

export function NotFound() {
  return (
    <main className="page">
      <Header title="Nicht gefunden" backTo="" />
      <p className="muted pad">Diese Seite gibt es nicht.</p>
    </main>
  );
}

/** Hält den Bildschirm während des Trainings an (wo unterstützt). */
function useWakeLock() {
  useEffect(() => {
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
  }, []);
}
