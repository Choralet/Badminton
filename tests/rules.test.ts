import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';

let env: RulesTestEnvironment;
const CODE = 'KX7P';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-shuttle',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const db = (uid?: string) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

async function createParty(uid: string, code = CODE) {
  const f = db(uid);
  const b = writeBatch(f);
  b.set(doc(f, 'parties', code), { code, name: 'ก๊วนจันทร์', createdBy: uid, createdAt: serverTimestamp() });
  b.set(doc(f, 'parties', code, 'members', uid), { nickname: 'Ton', joinedAt: serverTimestamp() });
  return b.commit();
}
const join = (uid: string, nick = 'Bank') =>
  setDoc(doc(db(uid), 'parties', CODE, 'members', uid), { nickname: nick, joinedAt: serverTimestamp() });

const match = {
  court: 1, kind: 'doubles', target: 21, games: 3, firstServer: 0, status: 'live', createdBy: 'alice',
  names: { t0: ['A', 'B'], t1: ['C', 'D'] }, playerIds: { t0: ['a', 'b'], t1: ['c', 'd'] }, colors: ['yellow', 'pink'],
};
const point = (seq: number, team: 0 | 1, by: string) => ({ seq, type: 'point', team, by, at: serverTimestamp() });

describe('parties', () => {
  it('a signed-in user can create a party and become its first member in one batch', async () => {
    await assertSucceeds(createParty('alice'));
  });
  it('rejects bad codes, signed-out users and forged creators', async () => {
    await assertFails(createParty('alice', 'ab12'));
    await assertFails(createParty('alice', 'OOOO')); // O is not in the code alphabet
    const f = db();
    await assertFails(setDoc(doc(f, 'parties', CODE), { code: CODE, name: 'x', createdBy: 'x', createdAt: serverTimestamp() }));
    const g = db('alice');
    await assertFails(setDoc(doc(g, 'parties', CODE), { code: CODE, name: 'x', createdBy: 'bob', createdAt: serverTimestamp() }));
  });
  it('cannot overwrite an existing party', async () => {
    await createParty('alice');
    await assertFails(createParty('mallory'));
  });
  it('anyone signed in can look up a code, nobody can list parties', async () => {
    await createParty('alice');
    await assertSucceeds(getDoc(doc(db('bob'), 'parties', CODE)));
    await assertFails(getDocs(collection(db('bob'), 'parties')));
    await assertFails(getDoc(doc(db(), 'parties', CODE)));
  });
});

describe('membership', () => {
  beforeEach(() => createParty('alice'));
  it('non-members cannot read inside a party', async () => {
    await assertFails(getDocs(collection(db('bob'), 'parties', CODE, 'players')));
    await assertFails(getDocs(collection(db('bob'), 'parties', CODE, 'matches')));
    await assertFails(getDocs(collection(db('bob'), 'parties', CODE, 'members')));
  });
  it('a user can check their own membership before joining', async () => {
    await assertSucceeds(getDoc(doc(db('bob'), 'parties', CODE, 'members', 'bob')));
  });
  it('joining with the code grants access', async () => {
    await assertSucceeds(join('bob'));
    await assertSucceeds(getDocs(collection(db('bob'), 'parties', CODE, 'players')));
  });
  it('cannot join a party that does not exist, or as someone else', async () => {
    await assertFails(setDoc(doc(db('bob'), 'parties', 'ZZZZ', 'members', 'bob'), { nickname: 'B', joinedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db('bob'), 'parties', CODE, 'members', 'carol'), { nickname: 'C', joinedAt: serverTimestamp() }));
  });
  it('members can rename themselves only', async () => {
    await join('bob');
    await assertSucceeds(updateDoc(doc(db('bob'), 'parties', CODE, 'members', 'bob'), { nickname: 'Bankk' }));
    await assertFails(updateDoc(doc(db('bob'), 'parties', CODE, 'members', 'alice'), { nickname: 'x' }));
  });
});

describe('players and matches', () => {
  beforeEach(async () => {
    await createParty('alice');
    await join('bob');
  });
  it('members add and check in players', async () => {
    const ref = doc(db('bob'), 'parties', CODE, 'players', 'p1');
    await assertSucceeds(setDoc(ref, { name: 'ปิง', createdBy: 'bob', createdAt: serverTimestamp(), checkedIn: true, checkedInAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(ref, { checkedIn: false, checkedInAt: null }));
    await assertFails(deleteDoc(ref));
  });
  it('members remove and restore players by flag only', async () => {
    const ref = doc(db('bob'), 'parties', CODE, 'players', 'p1');
    await setDoc(ref, { name: 'ปิง', createdBy: 'bob', createdAt: serverTimestamp(), checkedIn: true, checkedInAt: serverTimestamp() });
    await assertSucceeds(updateDoc(doc(db('alice'), 'parties', CODE, 'players', 'p1'), { removed: true }));
    await assertSucceeds(updateDoc(ref, { removed: false }));
    await assertFails(updateDoc(ref, { removed: 'yes' }));
    await assertFails(updateDoc(doc(db('eve'), 'parties', CODE, 'players', 'p1'), { removed: true }));
  });
  it('rejects matches with invalid settings', async () => {
    const f = db('alice');
    await assertFails(setDoc(doc(f, 'parties', CODE, 'matches', 'm1'), { ...match, target: 6 }));
    await assertFails(setDoc(doc(f, 'parties', CODE, 'matches', 'm1'), { ...match, court: 3 }));
    await assertSucceeds(setDoc(doc(f, 'parties', CODE, 'matches', 'm1'), match));
  });
  it('a started match keeps its settings; only the live summary and outcome change', async () => {
    const f = db('alice');
    await setDoc(doc(f, 'parties', CODE, 'matches', 'm1'), match);
    const g = db('bob');
    await assertSucceeds(updateDoc(doc(g, 'parties', CODE, 'matches', 'm1'), { live: { score: [1, 0] } }));
    await assertSucceeds(updateDoc(doc(g, 'parties', CODE, 'matches', 'm1'), { status: 'done' }));
    await assertFails(updateDoc(doc(g, 'parties', CODE, 'matches', 'm1'), { target: 15 }));
  });
  it('a stopped match stays stopped', async () => {
    const f = db('alice');
    await setDoc(doc(f, 'parties', CODE, 'matches', 'm1'), match);
    await assertSucceeds(updateDoc(doc(f, 'parties', CODE, 'matches', 'm1'), { status: 'abandoned' }));
    await assertFails(updateDoc(doc(db('bob'), 'parties', CODE, 'matches', 'm1'), { status: 'live', live: { score: [5, 3] } }));
  });
  it('any member ends and reopens the party; no new matches while it is ended', async () => {
    const g = db('bob');
    await assertSucceeds(updateDoc(doc(g, 'parties', CODE), { ended: true, endedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db('alice'), 'parties', CODE, 'matches', 'm1'), match));
    await assertFails(updateDoc(doc(g, 'parties', CODE), { ended: 'yes' }));
    await assertFails(updateDoc(doc(db('eve'), 'parties', CODE), { ended: false }));
    await assertSucceeds(updateDoc(doc(db('alice'), 'parties', CODE), { ended: false, endedAt: null }));
    await assertSucceeds(setDoc(doc(db('alice'), 'parties', CODE, 'matches', 'm1'), match));
  });
});

describe('rally events', () => {
  beforeEach(async () => {
    await createParty('alice');
    await join('bob');
    await setDoc(doc(db('alice'), 'parties', CODE, 'matches', 'm1'), match);
  });
  const ev = (uid: string, seq: number) => doc(db(uid), 'parties', CODE, 'matches', 'm1', 'events', String(seq));

  it('members append points and undos', async () => {
    await assertSucceeds(setDoc(ev('alice', 1), point(1, 0, 'alice')));
    await assertSucceeds(setDoc(ev('bob', 2), { seq: 2, type: 'undo', target: 1, by: 'bob', at: serverTimestamp() }));
  });
  it('a second phone cannot overwrite the same rally (duplicate tap counts once)', async () => {
    await assertSucceeds(setDoc(ev('alice', 1), point(1, 0, 'alice')));
    await assertFails(setDoc(ev('bob', 1), point(1, 0, 'bob')));
    await assertFails(setDoc(ev('bob', 1), point(1, 1, 'bob')));
  });
  it('events cannot be edited or deleted', async () => {
    await setDoc(ev('alice', 1), point(1, 0, 'alice'));
    await assertFails(updateDoc(ev('alice', 1), { team: 1 }));
    await assertFails(deleteDoc(ev('alice', 1)));
  });
  it('rejects mismatched ids, forged authors, bad teams and non-members', async () => {
    await assertFails(setDoc(ev('alice', 5), point(6, 0, 'alice')));
    await assertFails(setDoc(ev('alice', 1), point(1, 0, 'bob')));
    await assertFails(setDoc(ev('alice', 1), { seq: 1, type: 'point', team: 2, by: 'alice', at: serverTimestamp() }));
    await assertFails(setDoc(ev('mallory', 1), point(1, 0, 'mallory')));
  });
});
