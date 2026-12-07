import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { RallyPoint } from '../data/model';
import { useT } from '../i18n';

const W = 320;
const H = 120;

/**
 * Lead after every rally of one game: above the zero line team 0 is ahead, below it team 1.
 * Position carries the team as well as colour (red and pink are close), and the
 * rally-by-rally list under the chart is the text view of the same data.
 */
export function LeadChart({ rallies, colors, labels }: { rallies: RallyPoint[]; colors: [string, string]; labels: [string, string] }) {
  const t = useT();
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const n = rallies.length;
  const leads = [0, ...rallies.map((r) => r.lead)];
  const max = Math.max(3, ...leads.map(Math.abs));
  const x = (i: number) => (n === 0 ? 0 : (i / n) * W);
  const y = (v: number) => H / 2 - (v / max) * (H / 2 - 6);
  const line = leads.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join('');
  const area = `${line}L${W},${H / 2}L0,${H / 2}Z`;

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width) * n))));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const d = e.key === 'ArrowRight' ? 1 : -1;
      setHover((h) => Math.max(0, Math.min(n, (h ?? (d > 0 ? 0 : n)) + d)));
    }
  };

  const h = hover;
  const at = h === null ? null : { score: h === 0 ? [0, 0] : rallies[h - 1]!.score, lead: leads[h]! };
  const peak = leads.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
  const final = rallies.at(-1)?.score ?? [0, 0];
  const summary = `${labels[0]} ${final[0]}–${final[1]} ${labels[1]}. ${peak ? `${t.ahead(labels[peak > 0 ? 0 : 1])} +${Math.abs(peak)}` : t.level}.`;

  return (
    <div className="lc">
      <div
        className="lc-plot"
        tabIndex={0}
        role="img"
        aria-label={`${t.leadChart}. ${summary}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        onKeyDown={key}
        onBlur={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id={`${id}u`}><rect width={W} height={H / 2} /></clipPath>
            <clipPath id={`${id}d`}><rect y={H / 2} width={W} height={H / 2} /></clipPath>
          </defs>
          <path d={area} fill={colors[0]} fillOpacity={0.22} clipPath={`url(#${id}u)`} />
          <path d={area} fill={colors[1]} fillOpacity={0.22} clipPath={`url(#${id}d)`} />
          <line x1={0} x2={W} y1={H / 2} y2={H / 2} className="lc-zero" vectorEffect="non-scaling-stroke" />
          <path d={line} className="lc-line" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="lc-tick top num">+{max}</span>
        <span className="lc-tick bot num">+{max}</span>
        {h !== null && at && (
          <>
            <span className="lc-cross" style={{ left: `${(x(h) / W) * 100}%` }} />
            <span
              className="lc-dot"
              style={{ left: `${(x(h) / W) * 100}%`, top: `${(y(at.lead) / H) * 100}%`, background: at.lead === 0 ? 'var(--ink)' : colors[at.lead > 0 ? 0 : 1] }}
            />
            <span className={`lc-tip${h > n / 2 ? ' flip' : ''}`} style={{ left: `${(x(h) / W) * 100}%` }} role="status">
              <b className="num">{at.score[0]}–{at.score[1]}</b>
              <span>{h === 0 ? t.level : t.rallyN(h)}</span>
              {at.lead !== 0 && (
                <span className="key">
                  <i style={{ background: colors[at.lead > 0 ? 0 : 1] }} />
                  {t.ahead(labels[at.lead > 0 ? 0 : 1])} +{Math.abs(at.lead)}
                </span>
              )}
            </span>
          </>
        )}
      </div>
      <div className="lc-legend">
        <span><i style={{ background: colors[0] }} />↑ {t.ahead(labels[0])}</span>
        <span><i style={{ background: colors[1] }} />↓ {t.ahead(labels[1])}</span>
      </div>
    </div>
  );
}
