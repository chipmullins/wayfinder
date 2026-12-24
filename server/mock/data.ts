// Invented sample data shaped like the official API's responses. Used for tests and local development.
const icon = (n: number) => `https://render.guildwars2.com/file/${n.toString(16).toUpperCase().padStart(40, "0")}/${n}.png`;
const DAY = 86_400_000;

function itemDetails(id: number, type: string) {
  if (type === "Armor") return { type: ["Helm", "Shoulders", "Coat", "Gloves", "Leggings", "Boots"][id - 201], weight_class: "Heavy", defense: 127 };
  if (id === 207) return { type: "Axe", min_power: 950, max_power: 1050 };
  if (id === 113) return { type: "Food", duration_ms: 1_800_000, description: "30% Magic Find\n40% Gold from Monsters" };
  if (id === 213) return { type: "Rune", bonuses: ["+25 Healing Power", "+5% Boon Duration", "+50 Healing Power", "+10% Boon Duration", "+100 Healing Power", "+10% Outgoing Healing"] };
  if (id === 215) return { type: "Default", infix_upgrade: { buff: { description: "+9 Agony Resistance" }, attributes: [{ attribute: "AgonyResistance", modifier: 9 }] } };
  return undefined;
}

const itemRows: [number, string, string, string, string?][] = [
  [101, "Glob of Ectoplasm", "Exotic", "CraftingMaterial", "Salvage Item"],
  [102, "Mystic Clover", "Rare", "CraftingMaterial"],
  [103, "Amalgamated Gemstone", "Exotic", "CraftingMaterial"],
  [104, "Obsidian Shard", "Rare", "CraftingMaterial"],
  [83008, "Piece of Rare Unidentified Gear", "Rare", "Container"],
  [84731, "Piece of Unidentified Gear", "Fine", "Container"],
  [107, "Mithril Ore", "Basic", "CraftingMaterial", "Refine into <c=@flavor>Ingots.</c>"],
  [108, "Elder Wood Log", "Basic", "CraftingMaterial"],
  [109, "Vial of Powerful Blood", "Fine", "CraftingMaterial"],
  [110, "Gift of Exploration", "Legendary", "Trophy"],
  [111, "Copper-Fed Salvage-o-Matic", "Rare", "Gizmo"],
  [112, "Moldy Bread", "Junk", "Trophy"],
  [113, "Omnomberry Bar", "Masterwork", "Consumable"],
  [114, "20 Slot Mithril Bag", "Masterwork", "Bag"],
  [201, "Draconic Helm", "Ascended", "Armor"],
  [202, "Draconic Pauldrons", "Ascended", "Armor"],
  [203, "Draconic Coat", "Ascended", "Armor"],
  [204, "Draconic Gauntlets", "Ascended", "Armor"],
  [205, "Draconic Legs", "Ascended", "Armor"],
  [206, "Draconic Boots", "Exotic", "Armor"],
  [207, "Dawnforged Axe", "Ascended", "Weapon"],
  [208, "Dawnforged Shield", "Ascended", "Weapon"],
  [209, "Ad Infinitum", "Legendary", "Back"],
  [210, "Amulet of the Pale Dawn", "Ascended", "Trinket"],
  [211, "Ring of Quiet Tides", "Ascended", "Trinket"],
  [212, "Ember Earring", "Exotic", "Trinket"],
  [213, "Superior Rune of the Monk", "Exotic", "UpgradeComponent"],
  [214, "Relic of the Wayfinder", "Exotic", "Relic"],
  [216, "Dawnlit Greatsword", "Rare", "Weapon"],
  [217, "Brightsteel Hammer", "Exotic", "Weapon"],
  [218, "Mistwoven Mantle", "Rare", "Armor"],
  [215, "+9 Agony Infusion", "Ascended", "UpgradeComponent"],
  [219, "Dawnbringer", "Legendary", "Weapon"],
  [221, "Gift of Dawn", "Legendary", "Trophy"],
  [222, "Dawnlit Ingot", "Exotic", "CraftingMaterial"],
  [20797, "Bloodstone Shard", "Legendary", "Trophy"], // the game's own id, so the vendor price from the wiki applies
];
const items = itemRows.map(([id, name, rarity, type, description]) => ({
  id, name, rarity, type, description, level: id > 200 && id < 300 ? 80 : 0, vendor_value: 16, icon: icon(id),
  flags: rarity === "Legendary" ? ["AccountBound", "NoSell"] : [], chat_link: `[&AgE${id}AA=]`,
  details: itemDetails(id, type),
}));

const currencies = [
  [1, "Coin", 12_843_312], [2, "Karma", 4_812_330], [3, "Laurel", 312], [4, "Gem", 400], [23, "Spirit Shard", 1970],
  [32, "Unbound Magic", 21_055], [45, "Volatile Magic", 38_420], [63, "Astral Acclaim", 1240], [7, "Fractal Relic", 5410],
] as [number, string, number][];

const achievement = (id: number, name: string, requirement: string, count: number, points: number, extra = {}) => ({
  id, name, requirement, description: "", locked_text: "", type: "Default", flags: ["Permanent"], icon: icon(id),
  tiers: [{ count: Math.ceil(count / 2), points: Math.floor(points / 2) }, { count, points: Math.ceil(points / 2) }], ...extra,
});
const achievements = [
  achievement(1001, "World Explorer", "Reach 100% map completion in Central Tyria.", 186, 25),
  achievement(1002, "Vista Viewer", "Find and view every vista in Maguuma.", 62, 10),
  achievement(1003, "Janthir Cartographer", "Explore every area of Janthir Wilds.", 40, 5),
  achievement(1004, "Hidden Garden", "Find the hidden garden.", 1, 5, { flags: ["RequiresUnlock"], locked_text: "Speak with the gardener first." }),
  achievement(1005, "Fractal Master", "Complete fractal scales 76–100.", 60, 15),
  achievement(1006, "Fractal Savant", "Complete the recommended fractals for a week.", 7, 10),
  achievement(1007, "Tyrian Gourmet", "Cook and taste 50 unique dishes.", 50, 10),
  achievement(1008, "Keepsakes of the Sunken Shrine", "Collect every keepsake.", 4, 20, {
    type: "ItemSet",
    bits: [{ type: "Text", text: "Coral comb" }, { type: "Text", text: "Tide-worn bell" }, { type: "Text", text: "Pearl lantern" }, { type: "Item", id: 112 }],
  }),
  achievement(1009, "Keep Capturer", "Capture 100 keeps.", 100, 10, { flags: ["Repeatable"], point_cap: 50 }),
];
const categories = [
  { id: 11, name: "Explorer", description: "See the world.", order: 1, icon: icon(911), achievements: [1001, 1002, 1003, 1004].map((id) => ({ id })) },
  { id: 12, name: "Fractals of the Mists", description: "", order: 2, icon: icon(912), achievements: [{ id: 1005 }, { id: 1006 }] },
  { id: 13, name: "Rare Collections", description: "", order: 1, icon: icon(913), achievements: [{ id: 1007 }, { id: 1008 }] },
  { id: 14, name: "World vs. World", description: "", order: 3, icon: icon(914), achievements: [{ id: 1009 }] },
];
const groups = [
  { id: "GROUP-GENERAL", name: "General", description: "", order: 1, categories: [11, 12, 14] },
  { id: "GROUP-COLLECTIONS", name: "Collections", description: "", order: 2, categories: [13] },
];

const prices: [number, number, number][] = [
  ...[101, 103, 107, 108, 109].map((id): [number, number, number] => [id, id * 21, id * 24]),
  // What the game's own salvaging materials went for in December 2026.
  [19721, 1835, 1999], [19700, 36, 39], [19722, 28, 37], [19748, 14, 15], [19729, 53, 54], [19701, 118, 120], [19725, 62, 75],
  [19745, 105, 123], [19732, 135, 152], [89140, 89, 94], [24277, 1192, 1219],
  [83008, 1696, 1709], [84731, 172, 173], [113, 90, 140], [216, 1200, 2400], [217, 31_000, 38_500],
];

const recipe = (id: number, output: number, ingredients: [number, number][], extra: { type: string; id: number; count: number }[] = []) => ({
  id, output_item_id: output, output_item_count: 1, disciplines: ["Weaponsmith"], min_rating: 400,
  ingredients: [...ingredients.map(([item, count]) => ({ type: "Item", id: item, count })), ...extra],
});

const professionNames = ["Guardian", "Warrior", "Ranger", "Engineer", "Necromancer"];
const named = (id: number, name: string) => ({ id, name, description: `${name} in action.`, icon: icon(id) });

const raid = (id: string, wings: Record<string, string[]>) => ({
  id, wings: Object.entries(wings).map(([wing, events]) => ({ id: wing, events: events.map((event) => ({ id: event, type: "Boss" })) })),
});
const dungeon = (id: string, story: string, paths: string[]) => ({
  id, paths: [{ id: story, type: "Story" }, ...paths.map((path) => ({ id: path, type: "Explorable" }))],
});

export const publicData: Record<string, { id: number | string; [field: string]: unknown }[]> = {
  items,
  currencies: currencies.map(([id, name], i) => ({ id, name, order: i, description: `${name}, for spending.`, icon: icon(700 + id) })),
  achievements,
  "achievements/categories": categories,
  "achievements/groups": groups,
  materials: [
    { id: 5, name: "Basic Crafting Materials", items: [107, 108], order: 1 },
    { id: 29, name: "Intermediate Crafting Materials", items: [109, 101], order: 2 },
  ],
  specializations: [
    { id: 301, name: "Virtues", profession: "Guardian", elite: false, icon: icon(301), background: icon(301) },
    { id: 302, name: "Honor", profession: "Guardian", elite: false, icon: icon(302), background: icon(302) },
    { id: 303, name: "Firebrand", profession: "Guardian", elite: true, icon: icon(303), background: icon(303) },
    { id: 304, name: "Berserker", profession: "Warrior", elite: true, icon: icon(304), background: icon(304) },
    { id: 305, name: "Druid", profession: "Ranger", elite: true, icon: icon(305), background: icon(305) },
  ],
  traits: Array.from({ length: 9 }, (_, i) => ({ ...named(401 + i, `Trait ${i + 1}`), slot: "Major", tier: (i % 3) + 1, facts: [{ type: "Percent", text: "Damage Increase", icon: icon(921), percent: 10 }] })),
  skills: ["Mantra of Solace", "Mantra of Potence", "Stand Your Ground!", "Bow of Truth", "Mantra of Liberation"].map((name, i) => ({
    ...named(501 + i, name),
    slot: ["Heal", "Utility", "Utility", "Utility", "Elite"][i],
    facts: [
      { type: "Number", text: "Number of Targets", icon: icon(922), value: 5 },
      { type: "Recharge", text: "Recharge", icon: icon(923), value: 30 },
      { type: "Buff", text: "Apply Buff/Condition", icon: icon(924), status: "Might", duration: 10, apply_count: 3, description: "Increased outgoing damage; stacks intensity." },
      { type: "Damage", text: "Damage", icon: icon(925), hit_count: 2, dmg_multiplier: 0.75 },
    ],
    traited_facts: [
      { type: "Recharge", text: "Recharge", icon: icon(923), value: 24, requires_trait: 401, overrides: 1 },
      { type: "Number", text: "Conditions Removed", icon: icon(926), value: 2, requires_trait: 499 },
    ],
  })),
  professions: professionNames.map((id, i) => ({ id, name: id, icon: icon(601 + i), icon_big: icon(611 + i) })),
  raids: [
    raid("forsaken_thicket", {
      spirit_vale: ["vale_guardian", "spirit_woods", "gorseval", "sabetha"],
      salvation_pass: ["slothasor", "bandit_trio", "matthias"],
      stronghold_of_the_faithful: ["escort", "keep_construct", "twisted_castle", "xera"],
    }),
    raid("bastion_of_the_penitent", { bastion_of_the_penitent: ["cairn", "mursaat_overseer", "samarog", "deimos"] }),
    raid("mount_balrior", { mount_balrior: ["camp", "greer", "decima", "ura"] }),
  ],
  dungeons: [
    dungeon("ascalonian_catacombs", "ac_story", ["hodgins", "detha", "tzark"]),
    dungeon("caudecus_manor", "cm_story", ["asura", "seraph", "butler"]),
    dungeon("ruined_city_of_arah", "arah_story", ["jotun", "mursaat", "forgotten", "seer"]),
  ],
  recipes: [
    recipe(1, 219, [[216, 1], [221, 1], [20797, 1], [102, 77]]),
    recipe(2, 221, [[222, 100], [101, 500], [110, 1]], [{ type: "Currency", id: 32, count: 20_000 }]),
    recipe(3, 222, [[107, 20], [109, 1]]),
    recipe(4, 113, [[112, 2]], [{ type: "GuildUpgrade", id: 1, count: 1 }]),
  ],
  itemstats: [{ id: 801, name: "Harrier's" }],
  "commerce/prices": prices.map(([id, buy, sell]) => ({
    id, buys: { quantity: 500, unit_price: buy }, sells: { quantity: 300, unit_price: sell },
  })),
};

publicData.files = ["waypoint", "poi", "vista", "heart_full", "heropoint", "dungeon", "raid_entrance"].map((name, i) => ({ id: `map_${name}`, icon: icon(901 + i) }));
publicData.maps = [
  { id: 15, type: "Public" },
  { id: 23, type: "Public" },
  { id: 1210, type: "Public" },
  { id: 37, type: "Instance" },
];

export const publicLists: Record<string, string[]> = {
  worldbosses: ["admiral_taidha_covington", "claw_of_jormag", "drakkar", "fire_elemental", "great_jungle_wurm", "inquest_golem_mark_ii", "karka_queen", "megadestroyer", "modniir_ulgoth", "shadow_behemoth", "svanir_shaman_chief", "tequatl_the_sunless", "the_shatterer", "triple_trouble_wurm"],
  mapchests: ["auric_basin_heros_choice_chest", "crystal_oasis_heros_choice_chest", "domain_of_vabbi_heros_choice_chest", "dragons_stand_heros_choice_chest", "elon_riverlands_heros_choice_chest", "tangled_depths_heros_choice_chest", "the_desolation_heros_choice_chest", "verdant_brink_heros_choice_chest"],
  dailycrafting: ["charged_quartz_crystal", "glob_of_elder_spirit_residue", "lump_of_mithrilium", "spool_of_silk_weaving_thread", "spool_of_thick_elonian_cord"],
};

const stack = (id: number, count: number, extra = {}) => ({ id, count, ...extra });
const pad = <T>(slots: T[], size: number) => [...slots, ...Array<null>(size - slots.length).fill(null)];

const gear = [
  ["Helm", 201], ["Shoulders", 202], ["Coat", 203], ["Gloves", 204], ["Leggings", 205], ["Boots", 206], ["WeaponA1", 207],
  ["WeaponA2", 208], ["Backpack", 209], ["Amulet", 210], ["Ring1", 211], ["Accessory1", 212], ["Relic", 214],
].map(([slot, id]) => ({ id, slot, stats: slot === "Relic" ? undefined : { id: 801, attributes: { Healing: 63, Power: 45, BoonDuration: 45 } }, upgrades: Number(id) <= 206 ? [213] : undefined, infusions: id === 211 ? [215, 215, 215] : undefined, binding: "Account", tabs: [1] }));

const build = (name: string, profession: string, elite: number | null, active: boolean, tab: number) => ({
  tab, is_active: active,
  build: {
    name, profession,
    specializations: [{ id: 301, traits: [401, 402, 403] }, { id: 302, traits: [404, 405, 406] }, { id: elite, traits: elite ? [407, 408, 409] : [null, null, null] }],
    skills: { heal: 501, utilities: [502, 503, 504], elite: 505 },
  },
});

/** A creation date that puts this birthday the given number of days away. */
const birthdayIn = (days: number, turns: number) => new Date(Date.now() + (days - turns * 365) * DAY).toISOString();

const character = (name: string, race: string, profession: string, level: number, elite: number | null, hours: number, extra = {}) => ({
  name, race, profession, level, gender: "Female", age: hours * 3600, deaths: Math.round(hours / 3), created: "2015-06-23T10:00:00Z", last_modified: today(1), guild: null,
  crafting: [{ discipline: "Weaponsmith", rating: 500, active: true }, { discipline: "Artificer", rating: 450, active: true }],
  build_tabs: [build("Open world", profession, elite, true, 1), build("Raids", profession, elite, false, 2)],
  equipment: gear, equipment_tabs: [{ tab: 1, name: "Healer", is_active: true, equipment: gear }],
  bags: [{ id: 114, size: 20, inventory: pad([stack(83008, 87), stack(84731, 162), stack(101, 40), stack(113, 12), stack(112, 3, { binding: "Account" })], 20) }, null],
  ...extra,
});

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const trade = (id: number, item_id: number, price: number, quantity: number, created: number, purchased?: number) => ({
  id, item_id, price, quantity, created: hoursAgo(created), ...(purchased === undefined ? {} : { purchased: hoursAgo(purchased) }),
});

const today = (time: number) => new Date(Date.now() - (Date.now() % DAY) + time).toISOString();
const objective = (id: number, title: string, track: string, acclaim: number, current: number, complete: number) => ({
  id, title, track, acclaim, progress_current: current, progress_complete: complete, claimed: current >= complete,
});

export const accountData: Record<string, { needs?: string; body: () => unknown }> = {
  "/v2/account": {
    body: () => ({
      id: "11111111-2222-3333-4444-555555555555", name: "Sample.1234", age: 15_156_000, world: 1001, created: "2012-08-28T12:00:00Z",
      last_modified: today(1), access: ["GuildWars2", "HeartOfThorns", "PathOfFire"], commander: true,
      fractal_level: 100, daily_ap: 5000, monthly_ap: 200, wvw_rank: 1284,
    }),
  },
  "/v2/characters": {
    needs: "characters",
    body: () => [
      character("Aurelia Dawnmere", "Human", "Guardian", 80, 303, 1042, { guild: "GUILD-1" }),
      character("Krell Ironhide", "Charr", "Warrior", 80, 304, 688, { created: birthdayIn(1, 12) }),
      character("Sylvae of the Grove", "Sylvari", "Ranger", 80, 305, 512, { created: birthdayIn(18, 9) }),
      character("Tibbz", "Asura", "Engineer", 80, null, 301),
      character("Runa Frostborn", "Norn", "Necromancer", 62, null, 74, { created: birthdayIn(330, 3), last_modified: hoursAgo(24 * 90) }),
    ],
  },
  "/v2/account/bank": {
    needs: "inventories",
    body: () => pad([stack(101, 250), stack(102, 38), stack(103, 12), stack(104, 250), null, stack(110, 1, { binding: "Account" }), stack(84731, 250), stack(83008, 30), stack(113, 25), stack(216, 1), stack(217, 1), stack(218, 1, { binding: "Account" })], 60),
  },
  "/v2/account/inventory": { needs: "inventories", body: () => [stack(111, 1, { binding: "Account" }), null, null] },
  "/v2/account/materials": {
    needs: "inventories",
    body: () => [{ id: 107, category: 5, count: 1860 }, { id: 108, category: 5, count: 1250 }, { id: 109, category: 29, count: 260 }, { id: 101, category: 29, count: 0 }],
  },
  "/v2/account/wallet": { needs: "wallet", body: () => currencies.map(([id, , value]) => ({ id, value })) },
  "/v2/account/achievements": {
    needs: "progression",
    body: () => [
      { id: 1001, current: 180, max: 186, done: false }, { id: 1002, current: 62, max: 62, done: true }, { id: 1003, current: 21, max: 40, done: false },
      { id: 1005, current: 58, max: 60, done: false }, { id: 1006, current: 3, max: 7, done: false }, { id: 1007, current: 44, max: 50, done: false },
      { id: 1008, current: 2, max: 4, done: false, bits: [0, 2] }, { id: 1009, current: 73, max: 100, done: false, repeated: 8 },
      { id: 2963, current: 3, max: 8, done: false, repeated: 4, bits: [5, 6, 13] },
    ],
  },
  "/v2/account/mastery/points": { needs: "progression", body: () => ({ totals: [{ region: "Tyria", spent: 98, earned: 98 }, { region: "Maguuma", spent: 140, earned: 160 }], unlocked: [] }) },
  "/v2/account/wizardsvault/daily": {
    body: () => ({
      meta_progress_current: 1, meta_progress_complete: 4, meta_reward_item_id: 1, meta_reward_astral: 20, meta_reward_claimed: false,
      objectives: [objective(1, "Complete 3 Events", "PvE", 10, 3, 3), objective(2, "Gather 15 plants, ores or logs", "PvE", 10, 9, 15), objective(3, "Complete a Meta-Event or Events in Janthir or Events in Orr", "PvE", 10, 0, 1), objective(4, "Capture 2 camps", "WvW", 10, 0, 2)],
    }),
  },
  "/v2/account/wizardsvault/weekly": {
    body: () => ({
      meta_progress_current: 1, meta_progress_complete: 6, meta_reward_item_id: 1, meta_reward_astral: 450, meta_reward_claimed: false,
      objectives: [objective(5, "Complete 5 fractals", "PvE", 50, 3, 5), objective(6, "Complete a strike mission", "PvE", 50, 1, 1), objective(7, "Win 6 PvP matches", "PvP", 50, 2, 6)],
    }),
  },
  "/v2/account/wizardsvault/special": {
    body: () => ({ objectives: [objective(8, "Unlock 10 mastery points", "PvE", 150, 6, 10), objective(9, "Reach WvW rank 1,300", "WvW", 150, 1284, 1300)] }),
  },
  "/v2/account/mapchests": { needs: "progression", body: () => ["verdant_brink_heros_choice_chest", "auric_basin_heros_choice_chest"] },
  "/v2/account/worldbosses": { needs: "progression", body: () => ["tequatl_the_sunless", "shadow_behemoth"] },
  "/v2/account/dailycrafting": { needs: "progression", body: () => ["lump_of_mithrilium"] },
  "/v2/account/dungeons": { needs: "progression", body: () => ["hodgins", "detha"] },
  "/v2/commerce/delivery": { needs: "tradingpost", body: () => ({ coins: 184_250, items: [{ id: 109, count: 20 }, { id: 101, count: 5 }] }) },
  "/v2/commerce/transactions/current/buys": { needs: "tradingpost", body: () => [trade(1, 101, 2121, 100, 5), trade(2, 103, 2000, 10, 40), trade(3, 101, 2121, 50, 6)] },
  "/v2/commerce/transactions/current/sells": { needs: "tradingpost", body: () => [trade(4, 217, 38_500, 1, 30), trade(5, 109, 2700, 200, 70)] },
  "/v2/commerce/transactions/history/buys": { needs: "tradingpost", body: () => [trade(6, 101, 2110, 5, 9, 3), trade(7, 109, 2280, 20, 30, 28)] },
  "/v2/commerce/transactions/history/sells": { needs: "tradingpost", body: () => [trade(8, 107, 2500, 250, 60, 50), trade(9, 83008, 1709, 100, 20, 2)] },
  "/v2/account/raids": { needs: "progression", body: () => ["vale_guardian"] },
};
