# Shuttle Party

Badminton scoring for a party of friends: anyone can score from their own phone, everyone sees the same live score, and every result is kept. Thai and English.

- Plan and decisions: [`PLAN.md`](PLAN.md)
- Clickable design mockup: [`mockups/index.html`](mockups/index.html)

## Develop

```bash
npm install
npm test          # scoring engine tests (Vitest)
npm run dev       # local dev server
npm run build     # typecheck + production build
```

## Status

- [x] Scoring engine (`src/engine/match.ts`): BWF rally scoring, custom target 7–30 with cap target + 9, doubles serve rotation, interval and change of ends, undo as events.
- [ ] Party create/join + live sync on Firebase (free Spark plan)
- [ ] Screens from the mockup: first launch, home, lobby, setup, scoreboard, summary, table
