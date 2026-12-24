# Mistlog

Mistlog is a companion site for Guild Wars 2, and a side project of mine. You connect an API key and it puts your characters, bags, bank, achievements and dailies in one place, so you don't have to log in just to check which character is holding that one stack of ecto.

It's up at [mistlog.com](https://mistlog.com). The event timer and world map work without an account.

![Dashboard with upcoming events, Wizard's Vault progress and characters](docs/dashboard.webp)

| Event timer                                                                            | What should I do now?                                        |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| ![Timeline of world bosses and map metas, colored by expansion](docs/event-timer.webp) | ![An hour planned around events and dailies](docs/plan.webp) |

The account in the screenshots is made up.

## What it does

- **Event timer** for world bosses and map metas, with alerts for the ones you star.
- **World map** with waypoints, hearts and vistas. Events show up on it half an hour before they start.
- **What should I do now?** Tell it how long you have and it plans around events, dailies and achievements you've nearly finished.
- **Goals**: pick a legendary and see what you already own, what's missing and what it'll cost.
- **Trading Post**: your orders, whether you've been undercut, and alerts when something sells or hits the price you want.
- **Account value**: what all your stuff is worth, and what to sell, salvage or keep.
- **Progress**: charts over time, plus what you earned each time you played.
- **Everything else**: gear and builds, bank, wallet, dailies, raids and dungeons, achievements, and a search for that thing you know you put somewhere.

There's a phone app too, in `mobile/`, for iPhone and Android. It has most of the same features and sends notifications.

## How it's built

TypeScript all the way through. The site is React and Vite, the server is Express with Prisma and Postgres, and the app is React Native with Expo.

A few of the trickier parts:

- **The API only knows about right now.** There's no history, so the server saves a snapshot on every sync and builds the charts from those. Play sessions are worked out from how much your total play time went up between two syncs.
- **It has rate limits.** One full sync is about 20 requests, so accounts refresh every 5 minutes while you're on the site and every 3 hours when you're not.
- **It leaves things out.** Mystic Forge recipes and vendor prices come from the [wiki](https://wiki.guildwars2.com) instead. Event times aren't in there either, so those are written out by hand in `server/src/events/schedule.ts`.
- **API keys need looking after.** They're encrypted with AES-256-GCM and never sent back to the browser. Passwords are hashed with Argon2id.

## Running it yourself

You need Node 22 or newer, and Docker for the database. The project used to be called Wayfinder, so you'll still see that name on the repo and the database.

```sh
git clone https://github.com/chipmullins/wayfinder.git
cd wayfinder
npm install
docker compose up -d
```

Make a key for encrypting the saved API keys:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Put it in a file called `.env` in the project folder. The database login below is just the local one from `docker-compose.yml`.

```sh
DATABASE_URL=postgresql://wayfinder:wayfinder@localhost:5432/wayfinder
API_KEY_ENCRYPTION_KEY=your-key-here
```

Then:

```sh
npm run db:migrate
npm run dev
```

It runs at http://localhost:5173. You can make a GW2 API key on your [ArenaNet account page](https://account.arena.net/applications).

No GW2 account? `npm run dev:mock` runs it against a fake API and prints two keys you can use. Give it its own database, so the fake items don't mix with real ones.

For the tests, make a second database first. They wipe it on every run.

```sh
docker compose exec postgres createdb -U wayfinder wayfinder_test
npm test
```

## Still on the list

- Getting the phone app into the App Store and Google Play
- Password reset by email
- Festival events in the timer

## Legal

This is a free fan project. It isn't affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2, its icons and its game content belong to ArenaNet, LLC, and so do the world map and the desert background (`desert.webp`).
