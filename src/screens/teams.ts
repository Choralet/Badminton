import type { Team } from '../engine/match';
import type { T } from '../i18n';
import { COLORS, type MatchDoc } from '../data/model';

export const teamNames = (m: Pick<MatchDoc, 'names'>, team: Team) => (team === 0 ? m.names.t0 : m.names.t1).join(' + ');
export const teamColor = (m: Pick<MatchDoc, 'colors'>, team: Team) => COLORS[m.colors[team]];
export const teamLabel = (m: Pick<MatchDoc, 'colors'>, team: Team, t: T) => t.teamColor(t.colorName[m.colors[team]]);
