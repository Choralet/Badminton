# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite + TypeScript PWA on Firebase (Firestore, Anonymous Auth, Hosting). Chosen by the user (Firebase) on the plan's recommendation.

## Users

Groups of friends (a casual "ก๊วนแบด", typically 6–12 people) playing on rented indoor courts, usually 2 courts, in an evening session. Players rotate in and out; some never open the app and are added by name. Phones sit on the bench or in a hand between rallies and are read from 2–3 m away under bright court lighting.

## Product Purpose

Keep a correct, shared badminton score that every phone in the party sees live, decide fairly who plays next across the courts, and keep every result permanently so the group has a history.

## Positioning

A party, not a scorekeeper: anyone in the group can score from their own phone, duplicate taps from two phones count once, the app shows who serves and from which court (BWF rules, doubles rotation included), and it runs the waiting queue across two courts.

## Operating Context

- Indoor court, evening, bright overhead lighting, unreliable venue Wi‑Fi (offline taps must sync later).
- Joining is by a 4-character code, QR or link; nickname only, no account required.
- Matches: singles and doubles. Default format BWF 21 × best of 3, cap at 30.
- Language: Thai and English, switchable; player names are entered by users in either script.

## Capabilities and Constraints

- Anyone in the party can score (no single scorer lock); de-duplication is per rally.
- 2 courts with a shared queue (fewest games played, then longest wait).
- Scores are kept permanently (no party expiry).
- Undecided: product name ("Shuttle Party" is a placeholder), extra formats (21 × 1, 15 × 3, custom), shuttle cost split.

## Evidence on Hand

None yet. All names and scores in mockups are sample data.

## Product Principles

1. Readable from the bench: the score and the server are legible at 2–3 m.
2. One tap per rally, with undo always one tap away.
3. Every phone shows the same truth; no one has to ask "what's the score?"
4. Fair rotation is visible, so nobody has to argue about who's next.

## Accessibility & Inclusion

Team identity is never carried by colour alone (team names and positions also label it). Tap targets ≥ 48 px; text contrast ≥ 4.5:1.
