import { DayView, NotFound } from './components/DayView';
import { ExerciseView } from './components/ExerciseView';
import { History } from './components/History';
import { Home } from './components/Home';
import { RestTimerBar } from './components/RestTimerBar';
import { SettingsView } from './components/SettingsView';
import { useRoute } from './router';
import { useRestTimer } from './timer';

export default function App() {
  const route = useRoute();
  const timer = useRestTimer();
  const parts = route.split('/');

  let view;
  if (!route) view = <Home />;
  else if (parts[0] === 'history') view = <History />;
  else if (parts[0] === 'settings') view = <SettingsView />;
  else if (parts[0] === 'day' && parts.length === 2) view = <DayView dayId={parts[1]} />;
  else if (parts[0] === 'day' && parts[2] === 'ex' && parts[3]) view = <ExerciseView dayId={parts[1]} exId={parts[3]} timer={timer} />;
  else view = <NotFound />;

  return (
    <div className={`app ${timer.running || timer.finished ? 'has-timer' : ''}`}>
      {view}
      <RestTimerBar timer={timer} />
    </div>
  );
}
