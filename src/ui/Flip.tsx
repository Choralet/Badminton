import { useEffect, useRef } from 'react';

/**
 * Club flip-card numerals. A digit card remounts when its value changes (it is keyed by value),
 * which replays the flip animation; the first render doesn't animate.
 */
export function Flip({ value, big = false, className = '' }: { value: number; big?: boolean; className?: string }) {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  const s = big ? String(value) : String(value).padStart(2, ' ');
  return (
    <span className={`flip num ${big ? 'big ' : ''}${className}`} aria-label={String(value)} role="img">
      {[...s].map((d, i) => (
        <span key={`${i}-${d}`} className={`fc${d === ' ' ? ' blank' : ''}${mounted.current ? ' go' : ''}`} aria-hidden="true">
          {d === ' ' ? '0' : d}
        </span>
      ))}
    </span>
  );
}
