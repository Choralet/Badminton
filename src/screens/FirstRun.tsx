import { usePrefsCtx } from '../ctx';
import { useT } from '../i18n';
import { Logo } from '../ui/Logo';
import { LangPicker, ThemePicker } from './Pickers';

/** First launch: language and theme, pre-selected from the phone's own settings. */
export function FirstRun() {
  const { prefs, update } = usePrefsCtx();
  const t = useT();
  return (
    <main className="page">
      <div className="body" style={{ gap: 18 }}>
        <div className="mark" style={{ marginTop: 8 }}>
          <Logo />
          Shuttle Party
        </div>
        <h1 style={{ fontSize: 26 }}>
          ยินดีต้อนรับ
          <br />
          <span className="muted" style={{ fontWeight: 600 }}>Welcome</span>
        </h1>
        <LangPicker value={prefs.lang} onChange={(lang) => update({ lang })} />
        <ThemePicker value={prefs.theme} onChange={(theme) => update({ theme })} />
        <p className="small">{t.changeLater}</p>
        <button className="btn pri" type="button" style={{ marginTop: 'auto' }} onClick={() => update({ chosen: true })}>
          {t.getStarted}
        </button>
      </div>
    </main>
  );
}

export function SettingsBody({ onDone }: { onDone: () => void }) {
  const { prefs, update } = usePrefsCtx();
  const t = useT();
  return (
    <>
      <div className="row">
        <h2 className="sp">{t.settings}</h2>
        <button className="btn sec sm" type="button" onClick={onDone}>
          {t.done}
        </button>
      </div>
      <LangPicker value={prefs.lang} onChange={(lang) => update({ lang })} />
      <ThemePicker value={prefs.theme} onChange={(theme) => update({ theme })} />
      <p className="small">Shuttle Party · {__BUILD__}</p>
    </>
  );
}
