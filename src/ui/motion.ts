/** Shared motion helpers. Every one of them has a reduced-motion path that keeps the change visible. */

export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * FLIP: the element has already moved in the layout; play it from its old offset back to its new place.
 * Lifts it above its neighbours and un-clips its box while it travels. Reduced motion: a short fade-in.
 */
export function glide(el: HTMLElement, dx: number, dy: number, ms = 360) {
  if (reducedMotion()) {
    el.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    return;
  }
  const box = el.parentElement;
  const oldOverflow = box?.style.overflow ?? '';
  if (box) box.style.overflow = 'visible';
  el.style.position ||= 'relative';
  el.style.zIndex = '2';
  const a = el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms, easing: EASE_OUT });
  const done = () => {
    if (box) box.style.overflow = oldOverflow;
    el.style.zIndex = '';
  };
  a.onfinish = done;
  a.oncancel = done;
}

/**
 * The two halves of the scoreboard have just traded places in the layout: slide each from the other's slot.
 * The half that ends up on the left travels in front, so the pass reads as one card crossing the other.
 */
export function swapEnds(halves: HTMLElement[]) {
  if (halves.length !== 2) return;
  const [a, b] = halves as [HTMLElement, HTMLElement];
  if (reducedMotion()) {
    for (const el of halves) el.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    return;
  }
  const dx = b.getBoundingClientRect().left - a.getBoundingClientRect().left;
  const opts = { duration: 520, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' };
  a.style.zIndex = '2';
  a.animate([{ transform: `translateX(${dx}px) scale(1)` }, { transform: `translateX(${dx / 2}px) scale(0.97)` }, { transform: 'translateX(0) scale(1)' }], opts).onfinish = () => {
    a.style.zIndex = '';
  };
  b.animate([
    { transform: `translateX(${-dx}px) scale(1)`, filter: 'brightness(1)' },
    { transform: `translateX(${-dx / 2}px) scale(0.94)`, filter: 'brightness(0.85)' },
    { transform: 'translateX(0) scale(1)', filter: 'brightness(1)' },
  ], opts);
}

/** Play an element in from another element's box (position and size), e.g. a name landing in a team card. */
export function flyFrom(el: HTMLElement, from: DOMRect, ms = 380) {
  const to = el.getBoundingClientRect();
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  if (reducedMotion()) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    return;
  }
  const s = to.height ? from.height / to.height : 1;
  el.style.position ||= 'relative';
  el.style.zIndex = '3';
  el.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${s})`, transformOrigin: '0 0' },
      { transform: 'translate(0, 0) scale(1)', transformOrigin: '0 0' },
    ],
    { duration: ms, easing: EASE_OUT },
  ).onfinish = () => {
    el.style.zIndex = '';
  };
}

/** Draw the eye to an element that just took on a role (e.g. the new server): a short scale pop. */
export function pop(el: HTMLElement) {
  if (reducedMotion()) {
    el.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    return;
  }
  el.animate([{ transform: 'scale(0.8)' }, { transform: 'scale(1.08)', offset: 0.6 }, { transform: 'scale(1)' }], { duration: 300, easing: EASE_OUT });
}
