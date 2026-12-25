<div align="center">

<img src="frontend/public/ball.svg" alt="" width="46">

# CricTrack

Follow live cricket and score your own games, from the first delivery to the final result.

[**Live scores**](https://cricket-tracker-alpha.vercel.app/) · [**Leaderboards**](https://cricket-tracker-alpha.vercel.app/leaders) · [**Score a match**](https://cricket-tracker-alpha.vercel.app/quick)

[![CricTrack CI](https://github.com/LawishBhatia2501/cricket-tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/LawishBhatia2501/cricket-tracker/actions/workflows/ci.yml)

</div>

![Match centre showing live scores, a featured game, and the leading batters](docs/match-centre.png)

## About the project

CricTrack lets fans open a live scorecard and see who leads on runs or wickets. For your own games, score each delivery and follow the chase on a running scoreboard.

## Follow cricket

- Search by team, filter the current feed and star fixtures on this device.
- Select a fixture to see its start time, venue, innings totals, batting and bowling tables, and match leaders.
- Switch between most runs and most wickets to compare individual innings across live games. Open a player row to see the scorecard behind the ranking.

The public match centre reads [ESPNcricinfo’s scores feed](https://www.espncricinfo.com/rss/livescores.xml) and ESPN event summaries. It checks for fresh fixtures about once a minute. Feed coverage and timing vary. Rankings show how many live games supplied player figures and cover up to 36 matches. Cached responses can lag behind play. The public feed is independent of private group scoring.

## Score a local match

1. [Create an account](https://cricket-tracker-alpha.vercel.app/register) and open **Score a match**.
2. Enter two teams with 2–11 players each and choose 1–50 overs. The first two names open the batting and the first opposing player bowls.
3. Record runs, extras and wickets. Undo a delivery to correct a mistake. Choose the next bowler between overs and select fresh openers for the chase.
4. Open **My matches** to return to the scoreboard. The **Dugout** shows group career stats after a match ends.

Quick scoring creates a new group. For a recurring league, use **Groups** to invite teammates and **Umpire** to schedule games, run the toss and manage the squad. Members of the same group can follow and score its matches. Keep the invite code private.

<p align="center">
<img width="32%" src="docs/scorecard.png" alt="Mobile batting scorecard">
<img width="32%" src="docs/innings.png" alt="Selecting opening batters at the innings break">
</p>

## How it works

| Component | Implementation |
| --- | --- |
| [Match centre](frontend/src/pages/MatchCentre.jsx) | React, Vite, responsive layouts and local favourites |
| [Feed adapter](backend/src/utils/feed.js) | Parses RSS fixtures and separates batting innings from fielding placeholders |
| [Scoring API](backend/src/routes/events.js) | Authenticated Express commands, group membership checks and score revision checks |
| [Match engine](backend/src/sockets/matchSocket.js) | Strike rotation, wides, no-balls, dismissals, innings transitions and chase results |
| [Persistence](backend/src/config/postgres.js) | Mongoose validation with a PostgreSQL JSONB adapter, a transaction per command and a per-match advisory lock |

The hosted scorer saves over HTTPS. Other open scoreboards check for updates every five seconds. A stale scoring command is rejected so two scorers cannot silently apply a delivery to different versions of the same score. The PostgreSQL adapter handles the operations used here and evaluates some filters in Node.js. Larger leagues would benefit from dedicated SQL queries and indexes.

## Run locally

Use Node.js 24, npm and Docker. Run from the repository root.

```sh
npm ci --prefix backend
npm ci --prefix frontend
docker run --name crictrack-pg -d -p 127.0.0.1:55433:5432 -e POSTGRES_HOST_AUTH_METHOD=trust -v crictrack-data:/var/lib/postgresql/data postgres:17-alpine
printf 'DATABASE_URL=postgres://postgres@127.0.0.1:55433/postgres\nJWT_SECRET=%s\n' "$(openssl rand -hex 48)" > backend/.env
npm start --prefix backend
```

In another terminal run `npm run dev --prefix frontend`. Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to port 5000. The local Docker command uses trust authentication on loopback for development only. For an existing MongoDB installation, configure `MONGODB_URI` instead of `DATABASE_URL` and use a replica set for transactions. Switching providers does not migrate records.

## Verify

Run the following against a disposable local database with the backend running. Integration tests create users and matches.

```sh
node --test backend/test/*.test.js
npm run build --prefix frontend
cd frontend
npx playwright install chromium
npx playwright test
```

[GitHub Actions](.github/workflows/ci.yml) runs the production build, feed tests, API checks and a two-innings mobile scoring test against PostgreSQL.

## Production

Vercel builds the Vite site from `frontend/` and the Express service from `backend/`. The [frontend rewrite](frontend/vercel.json) forwards API requests to the production service. Update that destination when deploying a fork. Set a private `JWT_SECRET` and a pooled Neon `DATABASE_URL` with TLS on the API project. Verify [database readiness](https://cricket-tracker-alpha.vercel.app/api/health) after deployment.

Password registration and login work without email delivery. To require email verification and enable password recovery, configure `MAIL_USER` and `MAIL_PASS` for the Gmail transport and set `VITE_EMAIL_ENABLED=true` in the frontend. Google sign-in requires matching `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`. Never put database credentials or private keys in Vite variables.
