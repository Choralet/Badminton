import { signInAnonymously, type User } from 'firebase/auth';
import {
  addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { replay, type MatchEvent, type Team } from '../engine/match';
import { configOf, newCode, resultOf, summarize, type ColorKey, type MatchDoc } from './model';

export async function ensureUser(): Promise<User> {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  return (await signInAnonymously(auth)).user;
}
const uid = () => {
  if (!auth.currentUser) throw new Error('not signed in');
  return auth.currentUser.uid;
};

export const partyRef = (code: string) => doc(db, 'parties', code);
export const membersCol = (code: string) => collection(db, 'parties', code, 'members');
export const playersCol = (code: string) => collection(db, 'parties', code, 'players');
export const matchesCol = (code: string) => collection(db, 'parties', code, 'matches');
export const matchRef = (code: string, id: string) => doc(db, 'parties', code, 'matches', id);
export const eventsCol = (code: string, id: string) => collection(db, 'parties', code, 'matches', id, 'events');

// Compare the code, not the class: bundlers can load two copies of the SDK, which breaks instanceof.
export const isDenied = (e: unknown) => (e as { code?: unknown } | null)?.code === 'permission-denied';

/** Rejects if `p` hasn't settled after `ms`, so online-only steps fail visibly instead of hanging offline. */
function withTimeout<T>(p: Promise<T>, ms = 12000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('offline')), ms);
    p.then((v) => (clearTimeout(t), resolve(v)), (e) => (clearTimeout(t), reject(e)));
  });
}

export async function createParty(name: string, nickname: string): Promise<string> {
  await ensureUser();
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newCode();
    const b = writeBatch(db);
    b.set(partyRef(code), { code, name: name.trim(), createdBy: uid(), createdAt: serverTimestamp() });
    b.set(doc(membersCol(code), uid()), { nickname: nickname.trim(), joinedAt: serverTimestamp() });
    try {
      await withTimeout(b.commit());
      return code;
    } catch (e) {
      if (!isDenied(e)) throw e; // denied = that code is taken; try another
    }
  }
  throw new Error('no-code');
}

export type JoinResult = 'joined' | 'not-found';
export async function joinParty(code: string, nickname: string): Promise<JoinResult> {
  await ensureUser();
  const party = await withTimeout(getDoc(partyRef(code)));
  if (!party.exists()) return 'not-found';
  const me = doc(membersCol(code), uid());
  const mine = await withTimeout(getDoc(me));
  if (mine.exists()) await withTimeout(updateDoc(me, { nickname: nickname.trim() }));
  else await withTimeout(setDoc(me, { nickname: nickname.trim(), joinedAt: serverTimestamp() }));
  return 'joined';
}

/** True if this browser's user is already a member of the party. */
export async function isMember(code: string): Promise<boolean> {
  await ensureUser();
  const snap = await getDoc(doc(membersCol(code), uid()));
  return snap.exists();
}

/** Adds a player. If a removed player has the same name, brings them back instead, with their results. */
export async function addPlayer(code: string, name: string, removed: readonly { id: string; name: string }[] = []) {
  const n = name.trim();
  const back = removed.find((p) => p.name.trim().toLocaleLowerCase() === n.toLocaleLowerCase());
  if (back) return setRemoved(code, back.id, false);
  await addDoc(playersCol(code), {
    name: n, createdBy: uid(), createdAt: serverTimestamp(), checkedIn: true, checkedInAt: serverTimestamp(),
  });
}
export function setRemoved(code: string, playerId: string, removed: boolean) {
  return updateDoc(doc(playersCol(code), playerId), { removed });
}
export function setCheckedIn(code: string, playerId: string, checkedIn: boolean) {
  return updateDoc(doc(playersCol(code), playerId), { checkedIn, checkedInAt: checkedIn ? serverTimestamp() : null });
}

export interface NewMatch {
  court: 1 | 2;
  kind: 'singles' | 'doubles';
  target: number;
  games: 1 | 3;
  firstServer: Team;
  teams: [{ id: string; name: string }[], { id: string; name: string }[]];
  colors: [ColorKey, ColorKey];
}
/**
 * Creates the match and returns its id at once (the id is made on the phone), plus a promise that
 * settles when the server has it. Offline, the write waits in the local cache, so the caller
 * shouldn't block the scoreboard on `saved`.
 */
export function createMatch(code: string, m: NewMatch): { id: string; saved: Promise<void> } {
  const names = { t0: m.teams[0].map((p) => p.name), t1: m.teams[1].map((p) => p.name) };
  const base = { kind: m.kind, target: m.target, games: m.games, firstServer: m.firstServer, names };
  const ref = doc(matchesCol(code));
  const saved = setDoc(ref, {
    court: m.court, ...base,
    playerIds: { t0: m.teams[0].map((p) => p.id), t1: m.teams[1].map((p) => p.id) },
    colors: m.colors, status: 'live', createdBy: uid(), createdAt: serverTimestamp(),
    live: summarize(replay(configOf(base), [])),
  });
  return { id: ref.id, saved };
}

/** Outcome of trying to record a rally at a given number. */
export type AppendOutcome =
  | { kind: 'ok' }
  | { kind: 'duplicate' } // another phone already recorded this rally for the same team
  | { kind: 'conflict'; seq: number; team: Team }; // another phone gave this rally to the other team

/**
 * Write one event at `seq`. Rally slots are create-only (see firestore.rules), so if another
 * phone got there first this write is refused, and we report what that phone recorded.
 * Offline, the promise settles once the write reaches the server.
 */
export async function appendEvent(code: string, matchId: string, ev: MatchEvent): Promise<AppendOutcome> {
  const ref = doc(eventsCol(code, matchId), String(ev.seq));
  try {
    await setDoc(ref, { ...ev, by: uid(), at: serverTimestamp() });
    return { kind: 'ok' };
  } catch (e) {
    if (!isDenied(e)) throw e;
    const snap = await getDoc(ref);
    const theirs = snap.data() as MatchEvent | undefined;
    if (ev.type === 'point' && theirs?.type === 'point') {
      return theirs.team === ev.team ? { kind: 'duplicate' } : { kind: 'conflict', seq: ev.seq, team: theirs.team };
    }
    return { kind: 'duplicate' };
  }
}

/** After a rally is stored, refresh the small summary the lobby shows, and record the result when the match ends. */
export function publishState(code: string, m: MatchDoc, events: MatchEvent[]) {
  const s = replay(configOf(m), events);
  const result = resultOf(s);
  return updateDoc(matchRef(code, m.id), {
    live: summarize(s),
    status: result ? 'done' : 'live',
    result: result ?? null,
    endedAt: result ? serverTimestamp() : null,
  });
}

/** Ends the party in one write: live matches stop without a result, then the party turns read-only. */
export function endParty(code: string, liveMatchIds: readonly string[]) {
  const b = writeBatch(db);
  for (const id of liveMatchIds) b.update(matchRef(code, id), { status: 'abandoned', endedAt: serverTimestamp() });
  b.update(partyRef(code), { ended: true, endedAt: serverTimestamp() });
  return b.commit();
}
export function reopenParty(code: string) {
  return updateDoc(partyRef(code), { ended: false, endedAt: null });
}
export function abandonMatch(code: string, matchId: string) {
  return updateDoc(matchRef(code, matchId), { status: 'abandoned', endedAt: serverTimestamp() });
}
