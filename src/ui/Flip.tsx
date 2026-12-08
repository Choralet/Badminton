import { useEffect, useRef, useState } from 'react';

/**
 * Club flip-card numerals. Only a digit whose value changed turns over, the way a split-flap
 * board does: the old digit's top half folds down over the seam, then the new digit's bottom half
 * drops into place. Each card is keyed by its value, so a change mounts a new card; the card keeps
 * the digit it replaced from that moment on, so later re-renders (the same score arriving from
 * Firestore, say) can't cut the turn short. Nothing turns on first render.
 */
export function Flip({ value, big = false, className = '' }: { value: number; big?: boolean; className?: string }) {
  const s = big ? String(value) : String(value).padStart(2, ' ');
  const prev = useRef<string | null>(null);
  useEffect(() => {
    prev.current = s;
  });
  const before = prev.current;
  return (
    <span className={`flip num ${big ? 'big ' : ''}${className}`} aria-label={String(value)} role="img">
      {[...s].map((d, i) => {
        const changed = before !== null && (before.length !== s.length || before[i] !== d);
        // What this card showed before: '' = blank or new; null = unchanged (no turn).
        const old = !changed ? null : before.length === s.length && before[i] !== ' ' ? before[i]! : '';
        return <Card key={`${i}-${d}`} d={d} old={old} />;
      })}
    </span>
  );
}

function Card({ d, old }: { d: string; old: string | null }) {
  const [from] = useState(old); // fixed at mount
  return (
    <span className={`fc${d === ' ' ? ' blank' : ''}${from !== null ? ' go' : ''}`} aria-hidden="true">
      {d === ' ' ? '0' : d}
      {from !== null && (
        <>
          <span className="lf old-b">{from}</span>
          <span className="lf flap-t">{from}</span>
          <span className="lf flap-b">{d}</span>
        </>
      )}
    </span>
  );
}
