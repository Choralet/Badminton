import { useState } from 'react';
import type { T } from '../i18n';
import { useT } from '../i18n';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { SettingsBody } from './FirstRun';

/** User-facing text for a failed network step. */
export function errText(e: unknown, t: T): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === 'offline' || /unavailable|offline|network/i.test(msg)) return t.offline;
  return t.failed;
}

export function SettingsButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="ib" type="button" aria-label={t.settings} onClick={() => setOpen(true)}>
        <Icon name="gear" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label={t.settings}>
        <SettingsBody onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

export function Toast({ msg }: { msg: string | null }) {
  return (
    <div className={`toast${msg ? ' on' : ''}`} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
