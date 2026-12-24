export interface User {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}
export interface Account {
  id: string;
  name: string;
  permissions: string[];
  keyInvalid: boolean;
  lastSyncedAt: string | null;
  syncing: boolean;
}

export interface ItemDetails {
  attributes: { name: string; value: string }[];
  effects: string[];
  bonuses: string[];
  notes: string[];
}
export interface Item {
  id: number;
  name: string;
  rarity: string;
  type: string;
  level: number;
  icon: string | null;
  description: string;
  chatLink: string | null;
  details: ItemDetails;
}
export interface Stack extends Item {
  count: number;
  charges?: number;
  binding?: string;
  boundTo?: string;
}
export interface Place {
  place: string;
  count: number;
}
export interface ItemDetail {
  item: Item;
  total: number;
  places: Place[];
  price: { buy: number | null; sell: number | null } | null;
  vendorValue: number | null;
}

export interface CharacterSummary {
  name: string;
  level: number;
  race: string;
  profession: string;
  specialization: string | null;
  icon: string | null;
  age: number;
  birthday: { turns: number; at: number; gift: { name: string; contents: string[] }; waitingSince: number | null };
}
export interface Fact {
  icon: string | null;
  text: string;
  value: string | null;
  note?: string;
}
export interface Ability {
  name: string;
  kind: string;
  description: string;
  icon: string | null;
  facts: Fact[];
}
export interface Gear extends Item {
  slot: string;
  stats: string | null;
  upgrades: (Item & { count: number; worn: number })[];
}
export interface CharacterDetail extends CharacterSummary {
  deaths: number;
  created: string;
  guild: string | null;
  crafting: { discipline: string; rating: number; active: boolean }[];
  equipment: { tab: number; name: string; active: boolean; items: Gear[] }[];
  builds: {
    tab: number;
    name: string;
    active: boolean;
    skills: (Ability | null)[];
    specializations: { name: string; elite: boolean; icon: string | null; traits: (Ability | null)[] }[];
  }[];
  bags: { name: string; size: number; slots: (Stack | null)[] }[];
}

export interface Objective {
  id: number;
  title: string;
  track: string;
  acclaim: number;
  current: number;
  max: number;
  claimed: boolean;
}
export interface Vault {
  current: boolean;
  done: number | null;
  needed: number | null;
  bonus: number | null;
  bonusClaimed: boolean;
  objectives: Objective[];
}
export interface Check {
  id: string;
  name: string;
  done: boolean;
}
export interface Dailies {
  resets: { daily: number; weekly: number };
  vault: { daily: Vault | null; weekly: Vault | null; special: Vault | null };
  mapChests: Check[] | null;
  worldBosses: Check[] | null;
  dailyCrafting: Check[] | null;
}
export interface Weeklies {
  problem: string | null;
  resets: { weekly: number };
  vault: Vault | null;
  raids: { id: string; name: string; encounters: Check[] }[] | null;
  dungeons: {
    /** Paths that already count toward the next Dungeon Frequenter reward. Null without the permission. */
    frequenter: { current: number; max: number; paths: string[] } | null;
    days: { day: number; today: boolean; known: boolean }[];
    list: { id: string; name: string; paths: { id: string; name: string; done: boolean[] }[] }[];
  };
}

export interface Currency {
  id: number;
  name: string;
  description: string;
  icon: string | null;
  amount: number;
  isCoin: boolean;
}

/** In copper, after Trading Post fees: selling to the best offer now, or listing at the lowest price and waiting. */
export interface Worth {
  now: number;
  listed: number;
}
export interface Suggestion {
  item: Item;
  count: number;
  bound: boolean;
  action: "sell" | "vendor" | "salvage" | "keep";
  reason: string | null;
  worth: Worth;
  places: Place[];
}
export interface SuggestionGroup {
  total: Worth;
  count: number;
  rows: Suggestion[];
}
export interface AccountValue {
  problem: string | null;
  total: Worth;
  parts: { name: string; note?: string; worth: Worth }[];
  suggestions: { sell: SuggestionGroup; salvage: SuggestionGroup; keep: SuggestionGroup };
}
export interface Order {
  id: number;
  item: Item;
  price: number;
  quantity: number;
  created: string;
  best: number | null;
  beaten: boolean;
}
export interface TradingPost {
  problem: string | null;
  synced: boolean;
  delivery: { coins: number; items: Stack[] } | null;
  buying: { total: number; orders: Order[] };
  selling: { total: number; orders: Order[] };
  history: { id: number; side: "bought" | "sold"; item: Item; price: number; quantity: number; when: string }[];
}

export interface Achievement {
  id: number;
  name: string;
  description: string;
  requirement: string;
  icon: string | null;
  points: number;
  earned: number;
  current: number;
  max: number;
  status: "done" | "progress" | "todo" | "locked";
  repeatable: boolean;
  steps: { text: string; done: boolean }[];
  tracked: boolean;
}
export interface AchievementGroup {
  id: string;
  name: string;
  categories: { id: number; name: string; icon: string | null; total: number; done: number }[];
}

export interface Overview {
  problem: string | null;
  stats: {
    achievementPoints: number | null;
    masteryPoints: number | null;
    fractalLevel: number | null;
    wvwRank: number | null;
    age: number | null;
    created: string | null;
  };
  dailies: Dailies;
  near: Achievement[];
  wallet: Currency[] | null;
  characters: CharacterSummary[];
}

export interface GameEvent {
  id: string;
  name: string;
  map: string;
  group: string;
  starts: number[];
  minutes: number;
  waypoint?: string;
  wiki: string;
  worldBoss?: string;
  mapChest?: string;
}
export interface EventSchedule {
  serverTime: number;
  events: GameEvent[];
  tracked: string[];
}

export interface ProgressDay {
  day: string;
  coins: number | null;
  points: number | null;
  masteryPoints: number | null;
  wvwRank: number | null;
  playedSeconds: number | null;
}
export interface ProgressHistory {
  problem: string | null;
  days: ProgressDay[];
  currencies: { id: number; name: string; icon: string | null }[];
}
export interface PlaySession {
  id: string;
  startedAt: string;
  endedAt: string;
  playedSeconds: number;
  exact: boolean;
  coins: number;
  points: number;
  masteryPoints: number;
  itemsGained: number;
  currencies: { id: number; name: string; icon: string | null; change: number }[];
}
export interface ItemChange extends Item {
  change: number;
}

export interface AdminLogEntry {
  id: string;
  createdAt: string;
  action: string;
  adminName: string;
  targetId: string;
  targetName: string;
}
export interface AdminStats {
  users: { total: number; suspended: number; withAccount: number; newWeek: number; newMonth: number };
  active: { online: number; day: number; week: number; month: number };
  signups: { date: string; count: number }[];
  sync: { connected: number; badKeys: number; failing: { kind: string; error: string; accounts: number }[] };
  databaseBytes: number;
}
interface AdminUserBase {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  lastSeenAt: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  suspended: boolean;
}
export interface AdminUserRow extends AdminUserBase {
  gw2Accounts: string[];
}
export interface AdminUser extends AdminUserBase {
  canManage: boolean;
  canChangeRole: boolean;
  suspendedAt: string | null;
  sessions: number;
  resetLinkExpiresAt: string | null;
  gw2Accounts: {
    id: string;
    name: string;
    permissions: string[];
    keyInvalid: boolean;
    createdAt: string;
    lastSyncedAt: string | null;
  }[];
  log: AdminLogEntry[];
}

export interface GoalSummary {
  id: string;
  item: Item;
  quantity: number;
  progress: number;
  cost: number;
}
export type GoalMethod = "have" | "buy" | "craft" | "forge" | "vendor" | "earn";
export interface GoalOption {
  key: string;
  method: GoalMethod;
  count: number;
  price: { name: string; count: number; isCoin: boolean }[] | null;
}
export interface GoalStep {
  kind: "item" | "currency";
  id: number;
  name: string | null;
  icon: string | null;
  isCoin: boolean;
  need: number;
  have: number;
  spare: number;
  missing: number;
  method: GoalMethod;
  times?: number;
  average?: number;
  each: number | null;
  disciplines?: string[];
  rating?: number;
  options?: GoalOption[];
  chosen?: string;
  parts: GoalStep[];
}
export type GoalItem = Item & { places: Place[] };
export interface GoalDetail extends GoalSummary {
  coin: number | null;
  vendorCoin: number;
  buyInstead: number | null;
  plan: GoalStep;
  shopping: { id: number; count: number; each: number }[];
  currencies: { id: number; name: string; icon: string | null; need: number; have: number }[];
  earn: { id: number; count: number }[];
  items: GoalItem[];
}

export interface Price {
  buy: number | null;
  sell: number | null;
}
/** Waits for the lowest listing to drop to a price ("buy") or for the highest offer to reach it ("sell"). */
export interface PriceWatch {
  id: string;
  item: Item;
  side: "buy" | "sell";
  price: number;
  current: number | null;
  reachedAt: string | null;
}

export type PlaceKind = "waypoint" | "landmark" | "vista" | "heart" | "hero" | "mastery" | "dungeon" | "raid";
export type Point = [x: number, y: number];
export interface MapPlace {
  kind: PlaceKind;
  name: string;
  at: Point;
  link?: string;
}
export interface Sector {
  name: string;
  at: Point;
  outline: Point[];
}
export interface ZoneMap {
  id: number;
  name: string;
  region: string;
  levels: [min: number, max: number];
  sectors: Sector[];
  places: MapPlace[];
}
export interface WorldMapData {
  icons: Partial<Record<PlaceKind, string>>;
  maps: ZoneMap[];
}

export interface Announcement {
  id: string;
  kind: "info" | "maintenance";
  title: string;
  body: string;
  happensAt: string | null;
  createdAt: string;
  endsAt: string | null;
}
export interface PastAnnouncement extends Announcement {
  adminName: string;
  alertedDevices: number | null;
  dismissed: number;
  running: boolean;
}

export interface UsageTotals {
  views: number;
  visits: number;
  players: number;
  guestVisits: number;
  visitSeconds: number;
}
export interface PageUsage {
  page: string;
  views: number;
  players: number;
  visits: number;
  seconds: number;
  starts: number;
  ends: number;
  viewsBefore: number;
}
type Source = { name: string; visits: number }[];
export interface Usage {
  since: string | null;
  totals: UsageTotals;
  previous: UsageTotals | null;
  daily: { day: string; views: number; players: number; visits: number }[];
  pages: PageUsage[];
  hours: { weekday: number; hour: number; views: number }[];
  sources: { platforms: Source; devices: Source; browsers: Source; versions: Source; referrers: Source };
  people: { id: string; displayName: string; views: number; visits: number; seconds: number; favorite: string }[];
  live: { page: string; people: number }[];
}
type Popular = { name: string; players: number }[];
export interface Engagement {
  funnel: { signedUp: number; connected: number; cameBack: number; activeNow: number };
  features: Record<"stars" | "achievements" | "goals" | "watches" | "alerts" | "accounts", number>;
  retention: { week: string; joined: number; active: (number | null)[] }[];
  popular: { events: Popular; goals: Popular; watches: Popular };
}
