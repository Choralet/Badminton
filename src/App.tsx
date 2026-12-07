import { PrefsCtx } from './ctx';
import { DICTS, I18n } from './i18n';
import { usePrefs } from './prefs';
import { useRoute } from './router';
import { FirstRun } from './screens/FirstRun';
import { Home } from './screens/Home';
import { PartyGate } from './screens/PartyGate';

export function App() {
  const p = usePrefs();
  const route = useRoute();
  return (
    <PrefsCtx.Provider value={p}>
      <I18n.Provider value={DICTS[p.prefs.lang]}>
        {!p.prefs.chosen ? <FirstRun /> : route.name === 'home' ? <Home /> : <PartyGate key={route.code} route={route} />}
      </I18n.Provider>
    </PrefsCtx.Provider>
  );
}
