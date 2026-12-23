# CourtLine — Weekly Singles Tennis League

A mobile-first singles tennis league web app with automated no-repeat weekly pairings, validated tennis set score entry, live leaderboard standings, and one-tap group chat sharing.

Works **immediately locally** (via `localStorage` with an 8-player demo season) and deploys to **Google Cloud via Firebase (Cloud Firestore + Firebase Hosting)** on the Spark free tier (`$0/mo`) so players can submit scores from their phones with live real-time sync.

## Quick Start (Local)

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Core Features

- **Smart Weekly Pairing Engine (`src/lib/pairing.ts`)**
  - Uses exact minimum-weight perfect matching (≤20 players) + 2-opt optimizer (20+ players) to guarantee **zero repeat opponents** until a full round-robin cycle completes.
  - Handles weekly opt-outs ("Out this week") and rotates **Byes fairly** on odd counts so no player gets two byes before everyone has had one.
  - Supports **Pure Round-Robin** or **Skill-Balanced (NTRP)** modes, plus **click-to-swap** manual overrides before or after publishing.
- **Standard Tennis Scoring (`src/lib/tennis.ts`)**
  - Validates Best-of-3 sets (with 10-pt 3rd-set match tiebreak or full 3rd set), 8-game pro sets, Walkovers, and Retirements.
  - Follows USTA tiebreak scoring: a 10-point match tiebreak counts as 1 set and 1 game (1-0) toward game differential.
- **Leaderboard & Tiebreakers (`src/lib/standings.ts`)**
  - Ranks by: **Points → Win % → Head-to-Head → Set Diff → Game Diff → Games Won**.
  - Click any player to inspect their match history and remaining unplayed opponents.
- **Group Chat Copy**: One-tap formatted weekly schedule ready to paste into WhatsApp/iMessage.

## Deploy Live on Google Cloud (Firebase Firestore + Hosting)

> **Node.js note:** `firebase-tools` currently has an `undici` bug on Node v26 (`InvalidArgumentError: invalid onError method`). Use Node 22/24 LTS or the standalone Firebase CLI binary for macOS when running CLI auth/deploy commands.

1. Sign in and create/select a Firebase project:
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest projects:create courtline-tennis-<your-suffix> --display-name "CourtLine Tennis League"
   npx -y firebase-tools@latest use courtline-tennis-<your-suffix>
   ```
2. Provision **Cloud Firestore** and enable **Anonymous Auth** in Firebase Console (Authentication → Sign-in method → Anonymous), then create a Web App and fetch its config:
   ```bash
   npx -y firebase-tools@latest firestore:databases:create "(default)" --location="us-west2"
   npx -y firebase-tools@latest apps:create WEB "CourtLine Web"
   npx -y firebase-tools@latest apps:sdkconfig WEB
   ```
3. Copy those values into `.env` (matching `.env.example`).
4. Build and deploy Hosting + Firestore Security Rules (`firestore.rules`):
   ```bash
   npm run deploy
   ```
