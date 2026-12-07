import { THEMES, type Lang, type ThemeName } from '../prefs';
import { useT } from '../i18n';
import { Flip } from '../ui/Flip';

export function LangPicker({ value, onChange }: { value: Lang; onChange: (l: Lang) => void }) {
  return (
    <div className="tm" role="group" aria-label="ภาษา · Language">
      <h3>ภาษา · Language</h3>
      <button type="button" className="opt" aria-pressed={value === 'th'} onClick={() => onChange('th')} lang="th">
        ไทย<small>Thai</small>
        <span className="rd" />
      </button>
      <button type="button" className="opt" aria-pressed={value === 'en'} onClick={() => onChange('en')} lang="en">
        English<small>อังกฤษ</small>
        <span className="rd" />
      </button>
    </div>
  );
}

/** Each option previews itself: it renders in its own palette via data-theme. */
export function ThemePicker({ value, onChange }: { value: ThemeName; onChange: (t: ThemeName) => void }) {
  const t = useT();
  return (
    <div className="tm">
      <h3>{t.theme}</h3>
      <div className="ths" role="group" aria-label={t.theme}>
        {THEMES.map((k) => (
          <button key={k} type="button" className="th" aria-pressed={value === k} onClick={() => onChange(k)}>
            <span className="pv" data-theme={k} aria-hidden="true">
              <span className="pvb" />
              <span className="pvh">
                <span style={{ background: 'var(--A)' }}>
                  <Flip value={14} />
                </span>
                <span style={{ background: 'var(--B)' }}>
                  <Flip value={11} />
                </span>
              </span>
              <span className="pvs" />
            </span>
            <span className="tl">
              {t.themes[k][0]}
              <small>{t.themes[k][1]}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
