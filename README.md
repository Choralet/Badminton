# Shuttle Party

Badminton scoring for a party of friends: anyone can score from their own phone, everyone sees the same live score, and every result is kept. Thai and English.

- Plan and decisions: [`PLAN.md`](PLAN.md)
- Clickable design mockup: [`mockups/index.html`](mockups/index.html)

## Develop

```bash
npm install
npm test            # unit tests: scoring engine, queue, table (Vitest)
npm run test:rules  # Firestore security rules against the emulator (needs Java)
npm run e2e         # two phones, one party, against the emulators (needs Playwright + Chromium)
npm run dev         # dev server on the real Firebase project
npm run build       # typecheck + production build into dist/
npm run icons       # redraw favicon + home-screen icons from scripts/logo.mjs (needs Playwright)
```

To develop without touching real data, run the emulators and point the app at them:

```bash
npx firebase emulators:start --only firestore,auth --project demo-shuttle
```

```bash
VITE_EMULATORS=1 npm run dev
```

## Status

- [x] Scoring engine (`src/engine/match.ts`): BWF rally scoring, custom target 7–30 with cap target + 9, doubles serve rotation, interval and change of ends, undo as events.
- [x] Party create/join (code, link, QR) + live sync on Firebase (free Spark plan), security rules
- [x] Screens: first launch, home, join, lobby (courts · players · table), setup (tap a team next to each name), scoreboard, settings
- [x] Match summary: result, lead chart per game (with tooltip and a rally-by-rally text view), longest run, points won on serve, rallies, minutes, next match on the court, share
- [ ] Party summary/share, PWA install

## Deploy (free Spark plan)

Both steps need your Firebase login, so they run on your computer.

1. **Publish the security rules.** The database was created in production mode, which refuses every read and write until rules are published. Either paste `firestore.rules` into Firebase console → Firestore → Rules → Publish, or:
   ```bash
   npx firebase login
   ```
   ```bash
   npx firebase deploy --only firestore:rules
   ```
2. **Host the app** on Firebase Hosting (included in Spark: 10 GB storage, 360 MB/day transfer, roughly 1,300 app loads a day at ~270 KB each):
   ```bash
   npm run build && npx firebase deploy --only hosting
   ```
   It is then at `https://shuttle-party.web.app`. Invite links and QR codes use whatever address the app is opened from.
