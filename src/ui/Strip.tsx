import type { CSSProperties } from 'react';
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
  const box = (team: Team, ci: 0 | 1) => {
    const name = positions[team][ci];
    const isS = server === team && serverCourt === ci;
    const isR = server !== team && serverCourt === ci;
    const style = { '--t': colors[team], '--ti': '#1E1704' } as CSSProperties;
    return (
      <div className={`box${isS ? ' srv' : ''}${isR ? ' rcv' : ''}`} style={style}>
        {name && (
          <>
            <span className="pl">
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
    <div className="strip" role="img" aria-label={`${positions[server][serverCourt]} ${t.servesFirst}`}>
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
