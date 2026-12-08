import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { glide, pop } from './motion';
import type { Team } from '../engine/match';
import { useT } from '../i18n';
import { Shuttle } from './Icon';

export interface StripProps {
  /** Which team stands on the left half of the strip, then the right half. */
  order: [Team, Team];
  /** Per team: [name in right service court, name in left service court]; '' = nobody. */
  positions: [[string, string], [string, string]];
  server: Team;
  /** 0 = right service court, 1 = left. */
  serverCourt: 0 | 1;
  colors: [string, string];
}

/**
 * Top-down court. Each half faces the net, so the left half's right service court is its bottom row
 * and the right half's right service court is its top row.
 */
export function Strip({ order, positions, server, serverCourt, colors }: StripProps) {
  const t = useT();
  // When players change service boxes (or ends), each name slides from where it was to where it is,
  // so the rotation the rules just applied is visible rather than a sudden reshuffle.
  // Positions are layout offsets within the strip (offsets ignore transforms), so a re-render
  // mid-slide doesn't restart it. When service passes to the other side, the new server pops.
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(new Map<string, { x: number; y: number }>());
  const lastServer = useRef<string | null>(null);
  const serverName = positions[server][serverCourt];
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const now = new Map<string, { x: number; y: number }>();
    root.querySelectorAll<HTMLElement>('.pl[data-name]').forEach((el) => {
      const p = offsetIn(el, root);
      const was = last.current.get(el.dataset.name!);
      now.set(el.dataset.name!, p);
      if (was && (Math.abs(was.x - p.x) > 1 || Math.abs(was.y - p.y) > 1)) glide(el, was.x - p.x, was.y - p.y);
    });
    last.current = now;
    if (lastServer.current !== null && lastServer.current !== serverName) {
      const el = root.querySelector<HTMLElement>('.box.srv .pl');
      if (el) pop(el);
    }
    lastServer.current = serverName;
  });
  const box = (team: Team, ci: 0 | 1) => {
    const name = positions[team][ci];
    const isS = server === team && serverCourt === ci;
    const isR = server !== team && serverCourt === ci;
    const style = { '--t': colors[team], '--ti': '#1E1704' } as CSSProperties;
    return (
      <div className={`box${isS ? ' srv' : ''}${isR ? ' rcv' : ''}`} style={style}>
        {name && (
          <>
            <span className="pl" data-name={name}>
              {isS && <Shuttle />}
              {name}
            </span>
            <span className="side">{ci ? t.left : t.right}</span>
          </>
        )}
      </div>
    );
  };
  const [a, b] = order;
  return (
    <div className="strip" ref={ref} role="img" aria-label={`${positions[server][serverCourt]} ${t.servesFirst}`}>
      <div className="half L">
        {box(a, 1)}
        <div className="box" />
        {box(a, 0)}
        <div className="box" />
      </div>
      <div className="half R">
        <div className="box" />
        {box(b, 0)}
        <div className="box" />
        {box(b, 1)}
      </div>
    </div>
  );
}

/** Layout position of el inside root, ignoring any transform in flight. */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== root; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y };
}
