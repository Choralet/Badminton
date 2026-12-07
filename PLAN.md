# Shuttle Party — Badminton Score App (Plan v0.1, proposal)

A web app for keeping badminton scores with friends. One person opens a **party**, friends join from their phones with a code/QR, and everyone sees live scores, the court queue, and a session leaderboard.

Status: **milestone 2 built** (working app in `src/`, tested against the Firebase emulators). Design reference: `mockups/index.html`.

**Decided (7 Dec 2026):** Firebase on the free Spark plan, no billing account (see §6b) · anyone in the party can score · singles and doubles · 2 courts (so the queue moves into Phase 1) · Thai + English · scores kept permanently (no expiry).
**Also decided:** name stays **Shuttle Party** · each team picks a sports-day colour at match setup (no duplicates) · points per game default 21 with a custom target (7–30), win by 2, cap = target + 9 (max 30), interval at half the target; 1 game or best of 3.
**Also decided:** first launch asks for language (ไทย/English) and theme (Court green · Light · Dark); saved on the device (localStorage, not Firestore) and changeable in Settings. Themes share one layout and change colour only; B's umpire-call line lives in the scoreboard's top bar.
First launch pre-selects from the phone (language; system dark mode → Dark, light → Light). Cap rule confirmed: target + 9, max 30.
**Simplified (7 Dec 2026, after first real use):** no queue or check-in: setup is a roster where you tap a team next to each name (1 vs 1 = singles, 2 vs 2 = doubles), with swap/clear and add-a-player inline. Pink retired (too close to red, ΔE 8.3); white replaces it; defaults are yellow vs sky.
**Status:** milestone 2 done: create/join by code or QR link, players, 2 courts with live score in the lobby, match setup, scoreboard (anyone scores, duplicate taps counted once, conflict prompt, undo, offline queueing), results and party table, TH/EN and 3 themes. Match summary screen built (lead chart, longest run, won on serve, rallies, minutes, share); opens from the match-over panel and from the lobby's recent results. Match setup: tap names to fill teams (or pick a colour), Same teams as last time, Shuffle, Swap, Clear; rules fold into one line; sticky Start button names the match. Tests: 35 unit, 19 security-rule, 56 two-phone end-to-end checks. End party: anyone can end it (live matches stop without a result; lobby turns read-only with results and table; Ended tag on Home) and anyone can reopen it. Players can be removed (hidden, with Undo; re-adding the same name brings them back with their results).
Not built yet: party summary/share, PWA install + offline app shell. **To go live:** publish `firestore.rules` and host `dist/` (README → Deploy).

**What "anyone can score" changes (replaces the single-scorer lock in §5):** each tap is written as event number *N+1*, where *N* is the last event the tapping phone had seen. Event slots are create-only (a Firestore security rule rejects writing to a slot that already exists). If two phones tap the same side for the same rally, both try slot *N+1*; one wins and the other is rejected and dropped, so the rally counts once. If they tap **different** sides, the loser's phone asks "who won that rally?" instead of guessing. A phone that was offline replays the same check when it reconnects.

---

## 1. Problem & usage scene

Casual sessions (e.g. a rented court for 2 hours, 6–12 friends, 1–3 courts):

- Someone has to remember the score mid-rally. People forget, argue, or lose track of who serves.
- With more players than court spots, nobody knows **who plays next**, so whoever is loudest plays most.
- After the session there's no record of who won what.

**The usage scene drives the UI:** a phone propped on a bench or held between rallies, sweaty hands, bad gym lighting, glancing from 2–3 m away, unreliable venue Wi-Fi. So the scoreboard must be readable at a distance, tappable without precision, and keep working offline.

## 2. Core concepts

| Concept | Meaning |
|---|---|
| **Party** | One session. Has a short join code (e.g. `KX7P`), a QR code and a share link. Expires after N days (⚑). |
| **Member** | A device/person who joined the party. No account required: just a nickname. Role: `host`, `scorer`, or `viewer`. |
| **Player** | Someone who plays. Separate from Member, because some friends won't open the app; the host can add them by name. |
| **Court** | A physical court (1–N) with a current match and a queue. |
| **Match** | Singles or doubles, with a format (21×3, 21×1, 15×3, custom). |
| **Point event** | One rally won by side A or B. **The score is never stored directly; it is computed from the event log** (see §5). |

## 3. Features by phase

### Phase 1 (MVP): "score one court with friends live"
1. Create party → get code + QR + link. Join by code/link with a nickname.
2. Roster: add players (members or guests by name).
3. Start match: pick singles/doubles, choose players, choose format.
4. **Scoreboard screen**: two big tap halves (tap your side = point), undo, live sync to every member.
5. Correct BWF rally scoring: 21 points, must win by 2, capped at 30 (29–29 → next point wins), best of 3. Interval prompts at 11; change ends between games and at 11 in game 3.
6. **Serve tracking**: shows who serves and from which court (right on an even score, left on odd), including doubles rotation. Casual players get this wrong most often, so it's a real differentiator.
7. Match result + party match history.

### Phase 2: "run the whole session"
8. Multiple courts.
9. **Waiting queue with fair rotation**: players check in. When a court frees up, the app suggests the next 2/4 players by *fewest games played, then longest wait*, and the host confirms or swaps. Optional "mix partners" mode for doubles.
10. Session leaderboard: W/L, point difference, games played, best partner pair.
11. PWA: installable, keeps the screen awake (Screen Wake Lock API), works offline and syncs when back.
12. Share card: a result image for LINE/IG.

### Phase 3 (later / optional)
13. Optional login (Google/LINE) so history persists across parties.
14. Player rating (Elo/Glicko) across sessions.
15. Thai/English UI (⚑, might move earlier).
16. Spectator TV mode (big-screen view of all courts).

## 4. Screens

1. **Home**: Create party / Join party (code field + "scan QR").
2. **Join**: nickname, optional colour/avatar.
3. **Party lobby** (tabs): Courts · Queue · Players · Leaderboard. Share button always visible.
4. **Match setup**: pick players (with recently-played hints), format, who serves first (or a coin toss).
5. **Scoreboard** (most important screen; landscape, full-screen):
   - Each half of the screen is one side. Tap anywhere on a side = point.
   - Huge score digits, game count, server marker + service court.
   - Undo (always one tap), plus a small "edit" for corrections.
   - Interval / game-point / match-point states, with haptics on each point.
   - Guarding against accidental taps: ~400 ms debounce per side, and `touch-action: manipulation` so a double tap doesn't zoom.
6. **Match summary**: score per game, point-by-point momentum chart, "next match" CTA.
7. **Party summary**: leaderboard, all results, share.

UI direction via **impeccable**: this is an *Operate*-mode surface (task completion first, so precision and legibility outrank decoration). Workflow:
`/impeccable init` (writes PRODUCT.md) → `/impeccable shape scoreboard` and `shape lobby` (UX plan before code) → build → `/impeccable critique` + `audit` (contrast, tap targets, responsive) → `polish`.

## 5. Key technical design: event log, not a score counter

**Mechanism:** each tap appends an immutable `PointEvent {matchId, seq, side, memberId, clientTime}`. Undo appends an `Undo {targetSeq}` event. The scoreboard state (scores, games, server, service court, ends, interval) comes from one pure function:

```
replay(events, format) → MatchState
```

**Why:**
- **Sync conflicts become trivial.** If two phones each wrote `score = 12`, one update would silently win. Appending events never overwrites, so every device replays the same log and converges.
- **Undo is exact,** even across devices and across game boundaries (un-winning a game "just works").
- **The rules live in one testable function.** Serve rotation, the 30-point cap and change-of-ends are tricky; a pure function gets exhaustive unit tests (Vitest), including the full BWF doubles serving examples.
- **Free stats.** The momentum chart, longest run and serve-win % all fall out of the log.

**Double-count risk:** two scorers tapping the same rally would count it twice. Mitigation: **one active scorer per match** (a lock that the host can grant or transfer); everyone else views live. ⚑ The alternative, letting anyone tap, is more flexible but needs a "same rally" de-duplication heuristic, which is fragile.

## 6. Stack options ⚑ (biggest decision; costly to switch later)

Frontend (any option): **React + Vite + TypeScript**, PWA plugin, deploy as a static site.

| Option | Realtime / sync | Offline | Stats queries | Cost / ops | Notes |
|---|---|---|---|---|---|
| **A. Firebase** (Firestore + Anonymous Auth + Hosting) | Built-in listeners | **Built-in offline write queue**, which matters for gym Wi-Fi | Weak (NoSQL; compute stats client-side) | Free Spark tier is ample: ~60 events × 10 viewers ≈ 600 reads/match vs 50k/day | Fastest path to MVP. Vendor lock-in. |
| **B. Supabase** (Postgres + Realtime + anon auth) | Built-in | You build the offline queue yourself | **Strong (SQL)**, good for Phase 3 ratings | Free tier; free projects pause after ~1 week idle | Open source, portable. More offline work. |
| **C. Cloudflare Durable Objects / PartyKit** | One authoritative server per party (natural "room" fit) | DIY | DIY storage | Very cheap, low latency | Most code to write. Best if you want to learn backend/realtime. |

**Recommendation: A (Firebase) for Phase 1–2.** The offline queue is the feature hardest to build yourself and the one the gym scene needs most. Because the event-log design keeps the data portable, moving to B for SQL ratings later is a migration, not a rewrite.

## 6b. Running on Firebase for free (Spark plan) — decided

**Rule:** the project stays on the free **Spark** plan with **no billing account linked**. Without a billing account Google has nothing to charge; if a free limit is hit, that service pauses until its quota resets rather than billing. Upgrading to Blaze only happens if someone links a billing account (including by enabling a paid Google Cloud service in the Cloud console), so we never do that.

**What we use (all on Spark):** Firestore, Anonymous Auth, classic Firebase Hosting. The app is a static site, so GitHub Pages or Cloudflare Pages would also work as a free host.
**What we avoid (Blaze-only on new projects):** Cloud Functions, Cloud Storage, App Hosting. Nothing in the design needs a server: rules are enforced by Firestore security rules, and the share card is drawn on the phone.

**Budget check (Firestore free quota: 50k reads and 20k writes per day, reset daily at midnight US Pacific = 15:00 Bangkok, i.e. before an evening session):**

| One evening | Estimate |
|---|---|
| Matches | 2 courts × ~10 = 20 |
| Rallies | ~100 per match → ~2,000 |
| Writes (event + court summary per rally) | ~4,000 of 20,000 |
| Reads (each rally reaches every listening phone, ~10) | ~20,000 of 50,000 |

Comfortable for one session a day, with about 2× headroom. Reads scale with *rallies × phones watching*, so the design keeps that product small:
- The lobby listens to one small summary doc per court, never to rally lists.
- Only the open scoreboard listens to a match's rally events.
- History and the party table read one result doc per finished match (scores plus totals written at match end), never replaying old rallies.
- A phone that loses the connection, or hits the quota, keeps scoring locally and syncs later.

**Alternative if it ever gets tight:** Firebase Realtime Database (also free on Spark) charges by bandwidth (10 GB/month) and caps at 100 simultaneous connections, instead of counting reads. That gives more room for many phones watching live taps, but its offline queue on the web doesn't survive a page reload. Firestore's does, so Firestore stays the default.

## 7. Data model (Firestore-shaped; maps 1:1 to tables in B)

```
parties/{partyId}          code, name, hostMemberId, settings{defaultFormat, courts}, createdAt, expiresAt
  members/{memberId}       nickname, role, color, lastSeen
  players/{playerId}       name, memberId?, checkedIn, gamesPlayed, lastPlayedAt
  matches/{matchId}        court, format, sideA[playerIds], sideB[playerIds], firstServer,
                           status(setup|live|done), scorerMemberId, winner, summary(cached)
    events/{seq}           type(point|undo), side?, targetSeq?, memberId, clientTime
  queue/{entryId}          playerId, enqueuedAt
```

Security rules: only party members can read. Only the active scorer can append events to a match, and events are append-only (no update or delete).

## 8. Quality plan
- **Unit:** `replay()` covers deuce, the 29–29 cap, interval at 11, change of ends in game 3, singles/doubles serve courts, undo across game end.
- **E2E (Playwright):** two browser contexts. Host creates a party, a guest joins by code, the scorer taps, the viewer sees the update within 1 s. Also offline tap → reconnect → converge.
- **Design:** `/impeccable audit` before each phase ships (contrast ≥ 4.5:1, tap targets ≥ 48 px, landscape/portrait).

## 9. Decisions needed from you ⚑
1. **Backend:** A Firebase (recommended) / B Supabase / C Durable Objects. Whichever you pick, you'll need to create the project in your own account (I can't create it for you).
2. **Who can score:** single active scorer per match (recommended) vs anyone in the party.
3. **Typical session size:** how many courts and players? Singles, doubles, or both? This sets whether the queue belongs in Phase 1.
4. **Formats:** BWF 21×3 by default. Also 21×1, 15×3, custom target? Should the 30-point cap apply in casual games?
5. **Language:** Thai, English, or both from day one?
6. **History lifetime:** parties expire after a session (e.g. 7 days), or keep forever with login (Phase 3)?
7. **Name/branding:** "Shuttle Party" is a placeholder. Any preference for look/feel (e.g. sporty/high-energy vs calm/minimal)?

## 10. Milestones (after decisions)
1. Scaffold + `replay()` engine with full tests.
2. Party create/join + realtime scoreboard (single court) → **usable at your next session**.
3. Impeccable shape → build → critique/polish pass on scoreboard + lobby.
4. Phase 2 (courts, queue, leaderboard, PWA).
