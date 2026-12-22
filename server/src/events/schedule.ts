/**
 * Event schedule, in minutes after 00:00 UTC. Every event repeats at the same times each day.
 * Times follow the community-maintained timers at https://wiki.guildwars2.com/wiki/Event_timers.
 * When ArenaNet moves an event, this file is the only thing to change.
 */
export interface GameEvent {
  id: string;
  name: string;
  map: string;
  group: string;
  starts: number[];
  minutes: number;
  waypoint?: string;
  /** Wiki page title. */
  wiki: string;
  /** Ids the official API uses when it reports today's boss kills and map chests. */
  worldBoss?: string;
  mapChest?: string;
}

const DAY = 1440;
const at = (h: number, m = 0) => h * 60 + m;
const every = (period: number, first: number) =>
  Array.from({ length: Math.ceil((DAY - first) / period) }, (_, i) => first + i * period);

const H2 = 120;
const H3 = 180;

const BOSSES = "World bosses";
const CORE = "Core Tyria";
const HOT = "Heart of Thorns";
const POF = "Path of Fire";
const LW4 = "Living World Season 4";
const IBS = "The Icebrood Saga";
const EOD = "End of Dragons";
const SOTO = "Secrets of the Obscure";
const JW = "Janthir Wilds";
const VOE = "Visions of Eternity";
const PUBLIC = "Public instances";

export const events: GameEvent[] = [
  { id: "taidha", name: "Admiral Taidha Covington", map: "Bloodtide Coast", group: BOSSES, starts: every(H3, at(0)), minutes: 15, waypoint: "[&BKgBAAA=]", wiki: "Kill Admiral Taidha Covington", worldBoss: "admiral_taidha_covington" },
  { id: "svanir", name: "Svanir Shaman Chief", map: "Wayfarer Foothills", group: BOSSES, starts: every(H2, at(0, 15)), minutes: 15, waypoint: "[&BMIDAAA=]", wiki: "Svanir Shaman Chief", worldBoss: "svanir_shaman_chief" },
  { id: "megadestroyer", name: "Megadestroyer", map: "Mount Maelstrom", group: BOSSES, starts: every(H3, at(0, 30)), minutes: 15, waypoint: "[&BM0CAAA=]", wiki: "Megadestroyer", worldBoss: "megadestroyer" },
  { id: "fire-elemental", name: "Fire Elemental", map: "Metrica Province", group: BOSSES, starts: every(H2, at(0, 45)), minutes: 15, waypoint: "[&BEcAAAA=]", wiki: "Fire Elemental", worldBoss: "fire_elemental" },
  { id: "shatterer", name: "The Shatterer", map: "Blazeridge Steppes", group: BOSSES, starts: every(H3, at(1)), minutes: 15, waypoint: "[&BE4DAAA=]", wiki: "Slay the Shatterer", worldBoss: "the_shatterer" },
  { id: "jungle-wurm", name: "Great Jungle Wurm", map: "Caledon Forest", group: BOSSES, starts: every(H2, at(1, 15)), minutes: 15, waypoint: "[&BEEFAAA=]", wiki: "Defeat the great jungle wurm", worldBoss: "great_jungle_wurm" },
  { id: "ulgoth", name: "Modniir Ulgoth", map: "Harathi Hinterlands", group: BOSSES, starts: every(H3, at(1, 30)), minutes: 15, waypoint: "[&BLAAAAA=]", wiki: "Modniir Ulgoth", worldBoss: "modniir_ulgoth" },
  { id: "shadow-behemoth", name: "Shadow Behemoth", map: "Queensdale", group: BOSSES, starts: every(H2, at(1, 45)), minutes: 15, waypoint: "[&BPcAAAA=]", wiki: "Shadow Behemoth", worldBoss: "shadow_behemoth" },
  { id: "golem-mark-ii", name: "Inquest Golem Mark II", map: "Mount Maelstrom", group: BOSSES, starts: every(H3, at(2)), minutes: 15, waypoint: "[&BNQCAAA=]", wiki: "Defeat the Inquest's golem Mark II", worldBoss: "inquest_golem_mark_ii" },
  { id: "claw-of-jormag", name: "Claw of Jormag", map: "Frostgorge Sound", group: BOSSES, starts: every(H3, at(2, 30)), minutes: 15, waypoint: "[&BHoCAAA=]", wiki: "Claw of Jormag", worldBoss: "claw_of_jormag" },
  { id: "tequatl", name: "Tequatl the Sunless", map: "Sparkfly Fen", group: BOSSES, starts: [at(0), at(3), at(7), at(11, 30), at(16), at(19)], minutes: 30, waypoint: "[&BNABAAA=]", wiki: "Tequatl the Sunless", worldBoss: "tequatl_the_sunless" },
  { id: "triple-trouble", name: "Triple Trouble", map: "Bloodtide Coast", group: BOSSES, starts: [at(1), at(4), at(8), at(12, 30), at(17), at(20)], minutes: 30, waypoint: "[&BKoBAAA=]", wiki: "Triple Trouble", worldBoss: "triple_trouble_wurm" },
  { id: "karka-queen", name: "Karka Queen", map: "Southsun Cove", group: BOSSES, starts: [at(2), at(6), at(10, 30), at(15), at(18), at(23)], minutes: 30, waypoint: "[&BNUGAAA=]", wiki: "Karka Queen", worldBoss: "karka_queen" },

  { id: "ley-timberline", name: "Ley-Line Anomaly", map: "Timberline Falls", group: CORE, starts: every(360, at(0, 20)), minutes: 20, waypoint: "[&BEwCAAA=]", wiki: "Ley-Line Anomaly" },
  { id: "ley-iron-marches", name: "Ley-Line Anomaly", map: "Iron Marches", group: CORE, starts: every(360, at(2, 20)), minutes: 20, waypoint: "[&BOcBAAA=]", wiki: "Ley-Line Anomaly" },
  { id: "ley-gendarran", name: "Ley-Line Anomaly", map: "Gendarran Fields", group: CORE, starts: every(360, at(4, 20)), minutes: 20, waypoint: "[&BOQAAAA=]", wiki: "Ley-Line Anomaly" },
  { id: "dry-top", name: "Sandstorm!", map: "Dry Top", group: CORE, starts: every(60, at(0, 40)), minutes: 20, waypoint: "[&BIAHAAA=]", wiki: "Sandstorm!" },

  { id: "verdant-brink", name: "Night Bosses", map: "Verdant Brink", group: HOT, starts: every(H2, at(0, 10)), minutes: 20, waypoint: "[&BAgIAAA=]", wiki: "Night and the Enemy", mapChest: "verdant_brink_heros_choice_chest" },
  { id: "auric-basin", name: "Battle in Tarir (Octovine)", map: "Auric Basin", group: HOT, starts: every(H2, at(1)), minutes: 20, waypoint: "[&BAIIAAA=]", wiki: "Battle in Tarir", mapChest: "auric_basin_heros_choice_chest" },
  { id: "tangled-depths", name: "Chak Gerent", map: "Tangled Depths", group: HOT, starts: every(H2, at(0, 30)), minutes: 20, waypoint: "[&BPUHAAA=]", wiki: "King of the Jungle", mapChest: "tangled_depths_heros_choice_chest" },
  { id: "dragons-stand", name: "Advancing on the Blighting Towers", map: "Dragon's Stand", group: HOT, starts: every(H2, at(1, 30)), minutes: 120, waypoint: "[&BBAIAAA=]", wiki: "Advancing on the Blighting Towers", mapChest: "dragons_stand_heros_choice_chest" },

  { id: "crystal-oasis", name: "Casino Blitz", map: "Crystal Oasis", group: POF, starts: every(H2, at(0, 5)), minutes: 25, waypoint: "[&BLsKAAA=]", wiki: "Casino Blitz", mapChest: "crystal_oasis_heros_choice_chest" },
  { id: "desert-highlands", name: "Buried Treasure", map: "Desert Highlands", group: POF, starts: every(H2, at(1)), minutes: 20, waypoint: "[&BGsKAAA=]", wiki: "The Search for Buried Treasure" },
  { id: "elon-riverlands", name: "The Path to Ascension", map: "Elon Riverlands", group: POF, starts: every(H2, at(1, 30)), minutes: 45, waypoint: "[&BFMKAAA=]", wiki: "The Path to Ascension", mapChest: "elon_riverlands_heros_choice_chest" },
  { id: "maws-of-torment", name: "Maws of Torment", map: "The Desolation", group: POF, starts: every(H2, at(1)), minutes: 20, waypoint: "[&BKMKAAA=]", wiki: "Maws of Torment", mapChest: "the_desolation_heros_choice_chest" },
  { id: "junundu-rising", name: "Junundu Rising", map: "The Desolation", group: POF, starts: every(60, at(0, 30)), minutes: 20, waypoint: "[&BMEKAAA=]", wiki: "Junundu Rising", mapChest: "the_desolation_heros_choice_chest" },
  { id: "serpents-ire", name: "Serpents' Ire", map: "Domain of Vabbi", group: POF, starts: every(H2, at(0, 30)), minutes: 30, waypoint: "[&BHQKAAA=]", wiki: "Serpents' Ire", mapChest: "domain_of_vabbi_heros_choice_chest" },
  { id: "forged-with-fire", name: "Forged with Fire", map: "Domain of Vabbi", group: POF, starts: every(60, at(0)), minutes: 30, waypoint: "[&BO0KAAA=]", wiki: "Forged with Fire", mapChest: "domain_of_vabbi_heros_choice_chest" },

  { id: "palawadan", name: "Palawadan, Jewel of Istan", map: "Domain of Istan", group: LW4, starts: every(H2, at(1, 45)), minutes: 30, waypoint: "[&BAkLAAA=]", wiki: "Palawadan, Jewel of Istan (meta event)" },
  { id: "death-branded-shatterer", name: "Death-Branded Shatterer", map: "Jahai Bluffs", group: LW4, starts: every(H2, at(1, 15)), minutes: 15, waypoint: "[&BJMLAAA=]", wiki: "Destroy the Death-Branded Shatterer" },
  { id: "thunderhead-keep", name: "Thunderhead Keep", map: "Thunderhead Peaks", group: LW4, starts: every(H2, at(1, 45)), minutes: 20, waypoint: "[&BLsLAAA=]", wiki: "Thunderhead Keep (meta event)" },
  { id: "oil-floes", name: "The Oil Floes", map: "Thunderhead Peaks", group: LW4, starts: every(H2, at(0, 45)), minutes: 15, waypoint: "[&BKYLAAA=]", wiki: "The Oil Floes" },

  { id: "effigy", name: "Ceremony of the Sacred Flame", map: "Grothmar Valley", group: IBS, starts: every(H2, at(0, 10)), minutes: 15, waypoint: "[&BA4MAAA=]", wiki: "Ceremony of the Sacred Flame" },
  { id: "doomlore-shrine", name: "The Haunting of Doomlore Shrine", map: "Grothmar Valley", group: IBS, starts: every(H2, at(0, 38)), minutes: 22, waypoint: "[&BA4MAAA=]", wiki: "The Haunting of Doomlore Shrine" },
  { id: "ooze-pits", name: "The Ooze Pit Trials", map: "Grothmar Valley", group: IBS, starts: every(H2, at(1, 5)), minutes: 20, waypoint: "[&BPgLAAA=]", wiki: "The Ooze Pit Trials" },
  { id: "metal-concert", name: "A Concert for the Ages", map: "Grothmar Valley", group: IBS, starts: every(H2, at(1, 40)), minutes: 15, waypoint: "[&BPgLAAA=]", wiki: "A Concert for the Ages" },
  { id: "drakkar", name: "Drakkar and Spirits of the Wild", map: "Bjora Marches", group: IBS, starts: every(H2, at(1, 5)), minutes: 35, waypoint: "[&BDkMAAA=]", wiki: "Champion of the Ice Dragon", worldBoss: "drakkar" },
  { id: "storms-of-winter", name: "Storms of Winter", map: "Bjora Marches", group: IBS, starts: every(H2, at(1, 45)), minutes: 35, waypoint: "[&BCcMAAA=]", wiki: "Storms of Winter" },

  { id: "aetherblade-assault", name: "Aetherblade Assault", map: "Seitung Province", group: EOD, starts: every(H2, at(1, 30)), minutes: 30, waypoint: "[&BGUNAAA=]", wiki: "Aetherblade Assault", mapChest: "seitung_province_heros_choice_chest" },
  { id: "kaineng-blackout", name: "Kaineng Blackout", map: "New Kaineng City", group: EOD, starts: every(H2, at(0)), minutes: 40, waypoint: "[&BBkNAAA=]", wiki: "Kaineng Blackout", mapChest: "new_kaineng_city_heros_choice_chest" },
  { id: "gang-war", name: "The Gang War of Echovald", map: "The Echovald Wilds", group: EOD, starts: every(H2, at(0, 30)), minutes: 35, waypoint: "[&BMwMAAA=]", wiki: "The Gang War of Echovald", mapChest: "echovald_wilds_heros_choice_chest" },
  { id: "fort-aspenwood", name: "Assault on Fort Aspenwood", map: "The Echovald Wilds", group: EOD, starts: every(H2, at(1, 40)), minutes: 20, waypoint: "[&BPkMAAA=]", wiki: "Fort Aspenwood" },
  { id: "jade-sea", name: "The Battle for the Jade Sea", map: "Dragon's End", group: EOD, starts: every(H2, at(1)), minutes: 60, waypoint: "[&BKIMAAA=]", wiki: "The Battle for the Jade Sea", mapChest: "dragons_end_heros_choice_chest" },

  { id: "wizards-tower", name: "Unlocking the Wizard's Tower", map: "Skywatch Archipelago", group: SOTO, starts: every(H2, at(1)), minutes: 25, waypoint: "[&BL4NAAA=]", wiki: "Unlocking the Wizard's Tower", mapChest: "skywatch_archipelago_heros_choice_chest" },
  { id: "amnytas", name: "Defense of Amnytas", map: "Amnytas", group: SOTO, starts: every(H2, at(0)), minutes: 25, waypoint: "[&BDQOAAA=]", wiki: "The Defense of Amnytas", mapChest: "amnytas_heros_choice_chest" },

  { id: "mists-and-monsters", name: "Of Mists and Monsters", map: "Janthir Syntri", group: JW, starts: every(H2, at(0, 30)), minutes: 25, waypoint: "[&BCoPAAA=]", wiki: "Of Mists and Monsters", worldBoss: "mists_and_monsters_titans" },
  { id: "titanic-voyage", name: "A Titanic Voyage", map: "Bava Nisos", group: JW, starts: every(H2, at(1, 20)), minutes: 25, waypoint: "[&BGEPAAA=]", wiki: "A Titanic Voyage" },

  { id: "hammerhart-rumble", name: "Hammerhart Rumble!", map: "Shipwreck Strand", group: VOE, starts: every(H2, at(0, 40)), minutes: 20, waypoint: "[&BJEPAAA=]", wiki: "Hammerhart Rumble!" },
  { id: "secrets-of-the-weald", name: "Secrets of the Weald", map: "Starlit Weald", group: VOE, starts: every(H2, at(1, 40)), minutes: 35, waypoint: "[&BJ4PAAA=]", wiki: "Secrets of the Weald" },
  { id: "shackles-of-the-ancients", name: "Shackles of the Ancients", map: "Eternity's Garden", group: VOE, starts: every(H2, at(1, 15)), minutes: 25, waypoint: "[&BPwPAAA=]", wiki: "Shackles of the Ancients" },
  { id: "depths-of-cruelty", name: "Depths of Cruelty", map: "Leyspring Hollows", group: VOE, starts: every(H3, at(2)), minutes: 30, waypoint: "[&BDYQAAA=]", wiki: "Depths of Cruelty" },

  { id: "twisted-marionette", name: "Twisted Marionette", map: "Eye of the North", group: PUBLIC, starts: every(H2, at(0)), minutes: 20, waypoint: "[&BAkMAAA=]", wiki: "The Twisted Marionette" },
  { id: "battle-for-lions-arch", name: "Battle for Lion's Arch", map: "Eye of the North", group: PUBLIC, starts: every(H2, at(0, 30)), minutes: 15, waypoint: "[&BAkMAAA=]", wiki: "The Battle For Lion's Arch" },
  { id: "dragonstorm", name: "Dragonstorm", map: "Eye of the North", group: PUBLIC, starts: every(H2, at(1)), minutes: 20, waypoint: "[&BAkMAAA=]", wiki: "Dragonstorm" },
  { id: "tower-of-nightmares", name: "Tower of Nightmares", map: "Eye of the North", group: PUBLIC, starts: every(H2, at(1, 30)), minutes: 15, waypoint: "[&BAkMAAA=]", wiki: "The Tower of Nightmares (meta event)" },
  { id: "convergence-balrior", name: "Convergence: Mount Balrior", map: "Mount Balrior", group: PUBLIC, starts: every(H3, at(0)), minutes: 10, waypoint: "[&BK4OAAA=]", wiki: "Convergence: Mount Balrior", mapChest: "convergence_heros_choice_chest" },
  { id: "convergence-nexus", name: "Convergence: Nexus of Eternity", map: "Leyspring Hollows", group: PUBLIC, starts: every(H3, at(1)), minutes: 10, waypoint: "[&BB8QAAA=]", wiki: "Convergence: Nexus of Eternity", mapChest: "convergence_heros_choice_chest" },
  { id: "convergence-nayos", name: "Convergence: Outer Nayos", map: "Wizard's Tower", group: PUBLIC, starts: every(H3, at(1, 30)), minutes: 10, waypoint: "[&BB8OAAA=]", wiki: "Convergence: Outer Nayos", mapChest: "convergence_heros_choice_chest" },
];

export const eventIds = new Set(events.map((event) => event.id));
