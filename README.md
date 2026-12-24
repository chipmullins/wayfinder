# Mistlog

A Guild Wars 2 companion site. You connect an API key and it pulls your characters, bags, bank, wallet, achievements and dailies into one place, so you don't have to log in just to check which character is holding that one stack of ecto.

It also has an event timer for world bosses and map metas, which works without an account.

This is a side project, still a work in progress.

![Dashboard with upcoming events, Wizard's Vault progress and characters](docs/dashboard.webp)

| Event timer                                                                            | What should I do now?                                        |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| ![Timeline of world bosses and map metas, colored by expansion](docs/event-timer.webp) | ![An hour planned around events and dailies](docs/plan.webp) |

The screenshots use made-up data from the mock API.

## What it does

- **Event timer** as a timeline or a list, in your local time. Star the events you care about, copy the waypoint, or get a browser alert a few minutes before they start, even with the tab closed.
- **World map** of all the open-world maps up to Visions of Eternity, with waypoints, hearts, vistas and dungeon entrances. Events show up on it half an hour before they start.
- **What should I do now?** Say how long you have and it plans the time around upcoming events, unfinished dailies and achievements you've nearly finished.
- **Goals**: pick a legendary or any craftable item and see what you already own, what's missing and what it costs to finish.
- **Dailies**: Wizard's Vault, world bosses and map chests, checked off from your account.
- **Raids and dungeons**: raid clears this week, which dungeon paths you ran each day, and how close you are to the next Dungeon Frequenter reward.
- **Characters** with their gear, builds and bags, and a countdown to each one's next birthday gift.
- **Bank, materials and wallet**, plus a search that tells you where an item is.
- **Progress**: charts of your gold, achievement points and currencies, and what you earned each time you played.
- **Account value**: what your coin and items are worth after fees, with suggestions on what to sell, salvage or keep.
- **Trading Post**: open orders, whether you've been undercut or outbid, what's waiting for pickup and recent trades. Look up the price of anything, and get a browser alert when something sells, a buy order fills or an item reaches the price you're waiting for.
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

If `db:migrate` can't sign in (P1000), another Postgres is probably using port 5432. Change the port in `docker-compose.yml` and `DATABASE_URL`.

### Admin panel

Sign up on the site, then make your account a super admin:

```sh
npm run admin grant-super you@example.com
```

Reload and **Admin** shows up in the menu, with sign-up numbers, sync problems, user management, page analytics, and announcements that everyone on the site and in the app will see. There's no email service yet, so forgotten passwords go through a one-time reset link you make there.

Admins can manage players. Super admins can also make other people admins, and manage or delete those admins. Super admins themselves can only be added or removed with this command.

### The phone app

`mobile/` is an iPhone app with the same features, plus notifications. It's written in React Native with Expo and uses the same server. An Android version is next.

```sh
cd mobile
npm install
npx expo start
```

It needs a [development build](https://docs.expo.dev/develop/development-builds/introduction/) on the phone, because Expo Go can't receive notifications. While developing it looks for the server on the same computer. For a real build, set `EXPO_PUBLIC_API_URL` to the server's address.

### Tests

```sh
docker compose exec postgres createdb -U wayfinder wayfinder_test
npm test
```

The tests wipe their database, so they only run against one whose name ends in `_test`.

## Notes on how it works

**Syncing.** The GW2 API allows roughly 300 requests a minute per IP, and a full account sync takes 22 or so. The server saves a snapshot of each account and refreshes it every 5 minutes while that person is using the site, and every 3 hours when they're not. After 90 days away it stops until they come back. Item and achievement data is cached for two weeks.

**Prices.** Trading Post prices are cached for 5 minutes. Salvage estimates use the average results from the wiki's [salvage research](https://wiki.guildwars2.com/wiki/Category:Salvage_rates), in `server/src/views/salvage.ts`.

**Goals.** The API leaves out Mystic Forge recipes and vendor prices, so those are collected from the [wiki](https://wiki.guildwars2.com) into `server/src/goals/wiki-recipes.json`. After a game update that adds legendaries, `npm run recipes:import -w server` refreshes the file.

**Progress.** The API only knows how things are right now, so the charts start on the day you connect. Every sync updates that day's numbers, and there's always one in the last half hour before the daily reset.

**Play sessions.** These come from the account's total play time. When it goes up between two syncs, whatever changed in between counts as that session. Half an hour away from the game starts a new one.

**API keys.** The browser never gets your key back once you've saved it. Keys are encrypted with AES-256-GCM, and the encryption key lives in the environment, not the database. Lose that key and everyone has to reconnect. Passwords are hashed with Argon2id.

**Analytics.** Pages report a fixed name, how long they were visible and which browser they're in, never an address, a search or a character name. Everything stays in the same database for 400 days, and there are no outside trackers.

**Alerts.** Trades are checked every 10 minutes for players who turned those alerts on, and watched prices every 5 minutes. Browsers get them through web push, with the signing key derived from `API_KEY_ENCRYPTION_KEY`, which only works over HTTPS or on localhost. Phones get them through Expo's push service.

**World map.** The map images are ArenaNet's own, from their [tile service](https://wiki.guildwars2.com/wiki/API:Tile_service). The server keeps a copy of each tile someone looks at and checks for a newer one after a month. Markers and area names come from the API. Its answer is 8 MB, so the server trims that down and keeps it for two weeks.

**Event times.** The API doesn't have a schedule for these, so they're written out by hand in `server/src/events/schedule.ts` and checked against the [wiki](https://wiki.guildwars2.com/wiki/Event_timers). If a timer is off, that's the file to fix.

## Not done yet

- Password reset by email
- Festival events in the timer

## Legal

Non-commercial fan project, not affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2, its icons and its game content belong to ArenaNet, LLC, and so do the world map and the desert background (`desert.webp`).
