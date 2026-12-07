// Shuttle Party logo: a shuttlecock in flight on court green.
// One source of truth for the favicon, the home-screen icons and the in-app mark.
export const COURT = '#0F4B3A';
export const FEATHER = '#F6F6F0';
export const CORK = '#F6C846';

/** The shuttlecock, drawn in a 512 box around (256, 256). */
export const shuttle = `
  <g transform="translate(282 274) scale(0.9) translate(-256 -256) rotate(-32 256 256)">
    <path d="M200 330 L124 118 Q256 92 388 118 L312 330 Z" fill="${FEATHER}"/>
    <path d="M228 330 L201 112 M256 330 V106 M284 330 L311 112" stroke="${COURT}" stroke-width="11" stroke-linecap="round" fill="none"/>
    <path d="M170 252 Q256 238 342 252" stroke="${COURT}" stroke-width="11" fill="none"/>
    <path d="M194 330 H318 V344 A62 62 0 0 1 194 344 Z" fill="${CORK}"/>
  </g>`;

/**
 * @param {{ rounded?: boolean, scale?: number }} o
 *   rounded: rounded-square tile (favicon, in-app); false = full-bleed square (iOS and maskable icons crop it themselves)
 *   scale: shrink the shuttle to keep it inside a platform's safe zone
 */
export function logoSvg({ rounded = true, scale = 1 } = {}) {
  const bg = rounded ? `<rect width="512" height="512" rx="116" fill="${COURT}"/>` : `<rect width="512" height="512" fill="${COURT}"/>`;
  const inner = scale === 1 ? shuttle : `<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${shuttle}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${bg}${inner}</svg>`;
}
