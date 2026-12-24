import type { Character } from "../gw2/types.js";

// Birthdays come every 365 days, so they slip back a day each leap year.
const YEAR = 365 * 86_400_000;

const BOOSTERS = "2 Birthday Boosters";
const TELEPORTS = "5 Teleport to Friend";
const CARD = "Birthday Card";
const STATUETTES = "2 Black Lion Statuettes";
const SHARDS = "Bag of Spirit Shards";
const scroll = (level: number) => `Experience Scroll (level ${level})`;

/** What each year's gift holds, from https://wiki.guildwars2.com/wiki/Birthday_Gift. */
const GIFTS = [
  { name: "First Birthday Gift", contents: ["Birthday Booster", scroll(20), "Mini Queen Jennah"] },
  { name: "Second Birthday Gift", contents: ["Birthday Booster", scroll(20), SHARDS, "Birthday Blaster"] },
  { name: "Third Birthday Gift", contents: [BOOSTERS, scroll(30), TELEPORTS, "Celebratory Dye Pack"] },
  { name: "Fourth Birthday Gift", contents: [BOOSTERS, scroll(40), TELEPORTS, "Jubilant Dye Pack", CARD] },
  { name: "Fifth Birthday Gift", contents: [BOOSTERS, scroll(50), TELEPORTS, "Exuberant Dye Kit", CARD] },
  { name: "Sixth Birthday Gift", contents: [BOOSTERS, scroll(60), TELEPORTS, "Triumphant Dye Kit", CARD, STATUETTES] },
  { name: "Seventh Birthday Gift", contents: [BOOSTERS, TELEPORTS, "Victorious Dye Kit", CARD, STATUETTES] },
  { name: "Eighth Birthday Gift", contents: [BOOSTERS, TELEPORTS, "Dedicated Dye Kit", CARD, STATUETTES] },
  { name: "Ninth Birthday Gift", contents: [BOOSTERS, TELEPORTS, SHARDS, CARD, STATUETTES] },
  { name: "Tenth Birthday Gift", contents: [BOOSTERS, TELEPORTS, SHARDS, CARD, STATUETTES, "Proof of Legend"] },
];
const LATER_GIFT = { name: "Birthday Gift", contents: GIFTS.at(-1)!.contents };

export function birthday(character: Pick<Character, "created" | "last_modified">, now = Date.now()) {
  const created = Date.parse(character.created);
  const passed = Math.max(0, Math.floor((now - created) / YEAR));
  const last = created + passed * YEAR;
  const lastPlayed = Date.parse(character.last_modified ?? "");
  return {
    /** How old the character turns on the next birthday. */
    turns: passed + 1,
    at: last + YEAR,
    gift: GIFTS[passed] ?? LATER_GIFT,
    /** Gifts arrive by mail at login, so one is waiting if the character hasn't been played since. */
    waitingSince: passed > 0 && lastPlayed < last ? last : null,
  };
}
