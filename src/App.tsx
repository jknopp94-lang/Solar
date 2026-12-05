import { ExerciseView } from './components/ExerciseView';
import { History } from './components/History';
import { NotFound } from './components/NotFound';
import { Today } from './components/Today';
import { RestTimerBar } from './components/RestTimerBar';
import { SettingsView } from './components/SettingsView';
import { useRoute } from './router';
import { useRestTimer } from './timer';

export default function App() {
  const route = useRoute();
  const timer = useRestTimer();
  const parts = route.split('/');

  let view;
  if (!route) view = <Today />;
  else if (parts[0] === 'history') view = <History />;
  else if (parts[0] === 'settings') view = <SettingsView />;
  else if (parts[0] === 'ex' && parts[1]) view = <ExerciseView exId={parts[1]} timer={timer} />;
  // alte Links (#/day/…/ex/…) weiter unterstützen
  else if (parts[0] === 'day' && parts[2] === 'ex' && parts[3]) view = <ExerciseView exId={parts[3]} timer={timer} />;
  else if (parts[0] === 'day') view = <Today />;
  else view = <NotFound />;

  return (
    <div className={`app ${timer.running || timer.finished ? 'has-timer' : ''}`}>
      {view}
      <RestTimerBar timer={timer} />
    </div>
  );
}
