import { useCallback, useEffect, useMemo, useState } from 'react';
import { getDoc, getDocFromCache, getDocs, onSnapshot, orderBy, query, type Timestamp } from 'firebase/firestore';
import type { MatchEvent } from '../engine/match';
import { ensureUser, eventsCol, isMember, matchRef, matchesCol, membersCol, partyRef, playersCol } from './api';
import type { MatchDoc, Member, Party, Player } from './model';

export type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; error: string };

/** Signs in anonymously once and reports whether this browser is a member of the party. */
export function useMembership(code: string): Load<boolean> & { recheck: () => void } {
  const [state, setState] = useState<Load<boolean>>({ status: 'loading' });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    ensureUser()
      .then(() => isMember(code))
      .then((m) => live && setState({ status: 'ready', data: m }))
      .catch((e: unknown) => live && setState({ status: 'error', error: String(e) }));
    return () => {
      live = false;
    };
  }, [code, n]);
  return { ...state, recheck: () => setN((x) => x + 1) };
}

/** Everything the lobby shows. Listens only while mounted, so the scoreboard doesn't pay for it. */
export function useParty(code: string, enabled: boolean) {
  const [party, setParty] = useState<Party | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<MatchDoc[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const fail = (e: Error) => setError(e.message);
    const unsubs = [
      onSnapshot(partyRef(code), (s) => setParty(s.exists() ? (s.data() as Party) : null), fail),
      onSnapshot(membersCol(code), (s) => setMembers(s.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Member, 'uid'>) }))), fail),
      onSnapshot(query(playersCol(code), orderBy('createdAt')), (s) =>
        setPlayers(s.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: 'estimate' }) as Omit<Player, 'id'>) }))), fail),
      onSnapshot(query(matchesCol(code), orderBy('createdAt')), (s) =>
        setMatches(s.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: 'estimate' }) as Omit<MatchDoc, 'id'>) }))), fail),
    ];
    return () => unsubs.forEach((u) => u());
  }, [code, enabled]);
  // Removed players stay in Firestore (for Undo and re-adding), but nothing current shows them.
  const active = useMemo(() => players.filter((p) => !p.removed), [players]);
  const removed = useMemo(() => players.filter((p) => p.removed), [players]);
  return { party, members, players: active, removedPlayers: removed, matches, error };
}

/**
 * The scoreboard reads the match settings once (they never change) and listens to rallies only.
 * Pending local writes are included, so taps show instantly even offline.
 */
export function useMatch(code: string, matchId: string) {
  const [match, setMatch] = useState<MatchDoc | null>(null);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const ref = matchRef(code, matchId);
    // A match this phone just created may exist only in the local cache (offline), so fall back to it.
    getDoc(ref)
      .then((s) => (s.exists() ? s : getDocFromCache(ref)))
      .catch(() => getDocFromCache(ref))
      .then((s) => live && (s.exists() ? setMatch({ id: s.id, ...(s.data() as Omit<MatchDoc, 'id'>) }) : setError('not-found')))
      .catch((e: Error) => live && setError(e.message));
    const unsub = onSnapshot(
      query(eventsCol(code, matchId), orderBy('seq')),
      (s) => setEvents(s.docs.map((d) => d.data() as MatchEvent)),
      (e) => setError(e.message),
    );
    return () => {
      live = false;
      unsub();
    };
  }, [code, matchId]);
  /** Re-read the match from the server (e.g. after a write was refused because it was stopped elsewhere). */
  const refresh = useCallback(() => {
    getDoc(matchRef(code, matchId))
      .then((s) => s.exists() && setMatch({ id: s.id, ...(s.data() as Omit<MatchDoc, 'id'>) }))
      .catch(() => {});
  }, [code, matchId]);
  return { match, events, error, refresh };
}

export type TimedEvent = MatchEvent & { at: number | null };

/** A finished match's rallies, read once (no listener: the log doesn't change any more). */
export function useEventsOnce(code: string, matchId: string) {
  const [events, setEvents] = useState<TimedEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getDocs(query(eventsCol(code, matchId), orderBy('seq')))
      .then((s) => {
        if (!live) return;
        setEvents(
          s.docs.map((d) => {
            const v = d.data({ serverTimestamps: 'estimate' }) as MatchEvent & { at?: Timestamp | null };
            return { ...v, at: v.at ? v.at.toMillis() : null };
          }),
        );
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [code, matchId]);
  return { events, error };
}
