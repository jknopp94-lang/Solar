import { fmtClock } from '../format';
import type { RestTimer } from '../timer';

export function RestTimerBar({ timer }: { timer: RestTimer }) {
  if (timer.finished)
    return (
      <div className="timer done" role="alert" onClick={timer.dismiss}>
        <strong>Pause vorbei – nächster Satz!</strong>
        <button className="btn small ghost-on-accent" onClick={timer.dismiss}>OK</button>
      </div>
    );
  if (!timer.running) return null;
  const pct = timer.total ? Math.min(100, (timer.remaining / timer.total) * 100) : 0;
  return (
    <div className="timer" role="timer" aria-live="off">
      <div className="timer-progress" style={{ width: `${pct}%` }} />
      <button className="btn small" onClick={() => timer.add(-15)} aria-label="15 Sekunden weniger">−15</button>
      <div className="timer-main">
        <span className="timer-label">Pause</span>
        <span className="timer-clock">{fmtClock(timer.remaining)}</span>
      </div>
      <button className="btn small" onClick={() => timer.add(15)} aria-label="15 Sekunden mehr">+15</button>
      <button className="btn small" onClick={timer.stop} aria-label="Pause beenden">Stopp</button>
    </div>
  );
}
