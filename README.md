# Wayfinder for GW2

A Guild Wars 2 companion site. You connect an API key and it pulls your characters, bags, bank, wallet, achievements and dailies into one place, so you don't have to log in just to check which character is holding that one stack of ecto.

It also has an event timer for world bosses and map metas, which works without an account.

This is a side project, still a work in progress.

## What it does

- **Event timer** as a timeline or a list, in your local time. Star the events you care about, copy the waypoint, or get a browser alert a few minutes before they start, even with the tab closed.
- **What should I do now?** Say how long you have and it plans the time around upcoming events, unfinished dailies and achievements you've nearly finished.
- **Goals**: pick a legendary or any craftable item and see what you already own, what's missing and what it costs to finish.
- **Dailies**: Wizard's Vault, world bosses and map chests, checked off from your account.
- **Weeklies**: raid clears and which dungeon paths you ran each day.
- **Characters** with their gear, builds and bags.
- **Bank, materials and wallet**, plus a search that tells you where an item is.
- **Progress**: charts of your gold, achievement points and currencies, and what you earned each time you played.
- **Account value**: what your coin and items are worth after fees, with suggestions on what to sell, salvage or keep.
- **Trading Post**: open orders, whether you've been undercut or outbid, what's waiting for pickup and recent trades.
- **Achievements**, including the ones you're closest to finishing.

Most things link to their wiki page.

## Built with

React, Vite and TanStack Query on the front end. Express, Prisma and Postgres on the back end. TypeScript for both.

## Running it locally

You need Node 22+ and Docker.

```sh
git clone https://github.com/chipmullins/wayfinder.git
cd wayfinder
npm install
docker compose up -d
```

Make a file called `.env` in the project folder:

```sh
DATABASE_URL=postgresql://wayfinder:wayfinder@localhost:5432/wayfinder
API_KEY_ENCRYPTION_KEY=
```

`API_KEY_ENCRYPTION_KEY` encrypts the saved GW2 API keys. Generate one with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

The other settings have defaults, listed in `server/src/config.ts`.

Then:

```sh
npm run db:migrate
npm run dev
```

The site runs at http://localhost:5173. You can make an API key on your [ArenaNet account page](https://account.arena.net/applications).

No GW2 account handy? `npm run dev:mock` runs everything against a fake API and prints two keys you can connect with. Point it at a separate database, because the fake items get cached next to the real ones.

**If `db:migrate` says authentication failed (P1000)**, check whether another Postgres is already using port 5432. If so, change the port in `docker-compose.yml` to `"127.0.0.1:5433:5432"`, use `5433` in `DATABASE_URL`, and run `docker compose up -d` again.

### Admin panel

Sign up on the site, then make your account an admin:

```sh
npm run admin grant you@example.com
```

Reload the page and **Admin** shows up in the menu. It has sign-up and activity numbers, sync problems, and a list of users you can sign out, suspend, delete or make admins. There's no email service yet, so for a forgotten password you create a one-time reset link there and send it to the player yourself.

`npm run admin revoke` takes the role away. If you're locked out, `npm run admin reset-link you@example.com` prints a link for your own account.

### Tests

```sh
docker compose exec postgres createdb -U wayfinder wayfinder_test
npm test
```

The tests wipe their database, so they only run against one whose name ends in `_test`. Set `TEST_DATABASE_URL` if yours lives somewhere else.

## Notes on how it works

**Syncing.** The GW2 API allows roughly 300 requests a minute per IP, and a full account sync takes 22 or so. The server saves a snapshot of each account and refreshes it every 5 minutes, only while that person is using the site. Item and achievement data is cached for two weeks.

**Prices.** Trading Post prices are cached for 5 minutes. Salvage estimates use the average results from the wiki's [salvage research](https://wiki.guildwars2.com/wiki/Category:Salvage_rates), in `server/src/views/salvage.ts`.

**Goals.** Crafting recipes come from the API, which leaves out the Mystic Forge and vendor prices. Those are collected from the [wiki](https://wiki.guildwars2.com) into `server/src/goals/wiki-recipes.json`, so the running site never calls it. After a game update that adds legendaries, run `npm run recipes:import -w server`, which takes about five minutes. A few legendaries, like Prismatic Champion's Regalia, come from achievements and can't be planned.

**Progress.** The API only knows how things are right now, so the charts start on the day you connect. Every sync updates that day's numbers. Players who aren't on the site still get synced once a day, plus once more in the last half hour before the daily reset. If the server was off, it catches up when it starts, but a day it missed completely stays a gap.

Play sessions come from the account's total play time. When it goes up between two syncs, whatever changed in between counts as that session. Half an hour away from the game starts a new one.

**API keys.** The browser never gets your key back once you've saved it. Keys are encrypted with AES-256-GCM, and the encryption key lives in the environment, not the database. Lose that key and everyone has to reconnect. Passwords are hashed with Argon2id.

**Dungeon history.** The API only lists the paths you finished since the daily reset, so each sync saves that day's list. Days without a sync show a dash.

**Event alerts.** These use web push. The signing key is derived from `API_KEY_ENCRYPTION_KEY`, so there's nothing else to set up. The server has to be running to send them, and browsers only allow it over HTTPS or on localhost.

**Event times.** The API doesn't have a schedule for these, so they're written out by hand in `server/src/events/schedule.ts` and checked against the [wiki](https://wiki.guildwars2.com/wiki/Event_timers). If a timer is off, that's the file to fix.

## Deploying

```sh
npm ci
npm run build
npm run db:migrate
NODE_ENV=production npm start
```

The Express server also serves the built front end. It needs HTTPS, or sign-in cookies won't work. Set `APP_ORIGIN` to the public URL and `TRUST_PROXY` to the number of proxies in front of it.

## Not done yet

- Password reset by email
- Festival events in the timer

## Legal

Non-commercial fan project, not affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2 and its icons and game content belong to ArenaNet, LLC.
