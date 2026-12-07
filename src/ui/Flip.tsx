import { useEffect, useRef } from 'react';

/**
 * Club flip-card numerals. Only a digit whose value changed since the last render flips:
 * its card is keyed by value, so it remounts with the animation class. Nothing flips on first render.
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
        return (
          <span key={`${i}-${d}`} className={`fc${d === ' ' ? ' blank' : ''}${changed ? ' go' : ''}`} aria-hidden="true">
            {d === ' ' ? '0' : d}
          </span>
        );
      })}
    </span>
  );
}
