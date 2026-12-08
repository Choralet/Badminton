import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Longest the exit may take before the sheet closes anyway (e.g. animations disabled). */
const EXIT_FALLBACK_MS = 400;

/**
 * Bottom sheet on the native <dialog>: focus trap, Esc and backdrop close come free.
 * It rises from the bottom edge on open and drops back (faster) on close; its content stays
 * mounted until the drop finishes so the sheet doesn't collapse mid-exit.
 */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      setMounted(true);
      d.classList.remove('out');
      if (!d.open) d.showModal();
      return;
    }
    if (!d.open) {
      setMounted(false);
      return;
    }
    // Close when the drop animation ends (whatever its speed), with a fallback.
    const finish = () => {
      clearTimeout(timer);
      d.removeEventListener('animationend', onEnd);
      d.close();
      d.classList.remove('out');
      setMounted(false);
    };
    const onEnd = (e: AnimationEvent) => {
      if (e.target === d) finish();
    };
    const timer = setTimeout(finish, EXIT_FALLBACK_MS);
    d.addEventListener('animationend', onEnd);
    d.classList.add('out');
    return () => {
      clearTimeout(timer);
      d.removeEventListener('animationend', onEnd);
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // tap on the backdrop
      }}
    >
      {(open || mounted) && <div className="in-sheet">{children}</div>}
    </dialog>
  );
}
