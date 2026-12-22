# Wayfinder for GW2

A free Guild Wars 2 companion. Connect a GW2 API key to see your characters, bags, bank, wallet, achievements and dailies. The event timer works without an account.

## Running it

You need Node 22 or newer, and Docker (or your own Postgres).

```sh
docker compose up -d
npm install
cp .env.example .env    # then fill in API_KEY_ENCRYPTION_KEY, the file says how
npm run db:migrate
npm run dev
```

Open http://localhost:5173.

To try it without a real account, run `npm run dev:mock` instead. It starts a stand-in for the GW2 API with made-up data and prints two keys you can paste in. Use a separate database for this, because sample items are cached alongside real ones.

## Tests

```sh
docker compose exec postgres createdb -U wayfinder wayfinder_test
npm test
```

Set `TEST_DATABASE_URL` to use a different database. Its name has to end in `_test`, since the tests clear it.

## How it fits together

- `client/` is the React app, built with Vite.
- `server/` is the Express API, with Prisma and Postgres.
- `server/src/gw2/` talks to the official API. Player data is copied into `Snapshot` rows every 5 minutes while someone is using the site. Items, skills and achievements go in `GameData` and are refreshed after two weeks. Trading Post prices last 5 minutes.
- `server/src/events/schedule.ts` holds the event times. If ArenaNet moves an event, change it there.

### Keys and passwords

Passwords are hashed with Argon2id. API keys are encrypted with AES-256-GCM using `API_KEY_ENCRYPTION_KEY`, which stays out of the database. Back that value up: without it, stored keys can't be read and players have to connect again.

### Limits

The GW2 API allows about 300 calls a minute from one address, and one sync takes 17. That's enough for around 70 people online at once. Past that, sync less often or spread the work out.

## Deploying

```sh
npm ci
npm run build
npm run db:migrate
NODE_ENV=production npm start
```

The server also serves the built client. Put it behind HTTPS, since sign-in cookies need it in production. Set `APP_ORIGIN` to the public address and `TRUST_PROXY` to the number of proxies in front.

## Legal

Wayfinder is a non-commercial fan project. It isn't affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2, its icons and all game content belong to ArenaNet, LLC. Event times follow the [Guild Wars 2 Wiki](https://wiki.guildwars2.com/wiki/Event_timers).
