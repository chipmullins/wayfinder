// The parts of the official API's responses that Mistlog uses.

export interface TokenInfo {
  id: string;
  name: string;
  permissions: string[];
}

export interface Account {
  id: string;
  name: string;
  age: number;
  world: number;
  created: string;
  last_modified?: string;
  access: string[];
  commander: boolean;
  fractal_level?: number;
  daily_ap?: number;
  monthly_ap?: number;
  wvw_rank?: number;
  wvw?: { rank?: number };
}

export interface ItemStack {
  id: number;
  count: number;
  charges?: number;
  binding?: "Account" | "Character";
  bound_to?: string;
  upgrades?: number[];
  infusions?: number[];
  stats?: { id: number; attributes?: Record<string, number> };
}

export interface EquipmentPiece extends Omit<ItemStack, "count"> {
  slot?: string;
  tabs?: number[];
}

export interface BuildTab {
  tab: number;
  is_active: boolean;
  build: {
    name: string;
    profession: string;
    specializations: { id: number | null; traits: (number | null)[] | null }[];
    skills: { heal: number | null; utilities: (number | null)[]; elite: number | null };
  };
}

export interface Character {
  name: string;
  race: string;
  gender: string;
  profession: string;
  level: number;
  guild?: string | null;
  age: number;
  created: string;
  last_modified?: string;
  deaths: number;
  crafting?: { discipline: string; rating: number; active: boolean }[];
  build_tabs?: BuildTab[];
  equipment?: EquipmentPiece[];
  equipment_tabs?: { tab: number; name: string; is_active: boolean; equipment: EquipmentPiece[] }[];
  bags?: ({ id: number; size: number; inventory: (ItemStack | null)[] } | null)[];
}

export interface MaterialStack {
  id: number;
  category: number;
  count: number;
  binding?: string;
}
export interface WalletEntry {
  id: number;
  value: number;
}

export interface AchievementProgress {
  id: number;
  bits?: number[];
  current?: number;
  max?: number;
  done: boolean;
  repeated?: number;
  unlocked?: boolean;
}

export interface VaultObjective {
  id: number;
  title: string;
  track: string;
  acclaim: number;
  progress_current: number;
  progress_complete: number;
  claimed: boolean;
}
export interface Vault {
  meta_progress_current?: number;
  meta_progress_complete?: number;
  meta_reward_astral?: number;
  meta_reward_claimed?: boolean;
  objectives: VaultObjective[];
}

export interface MasteryPoints {
  totals: { region: string; spent: number; earned: number }[];
}

export interface Item {
  id: number;
  name: string;
  description?: string;
  type: string;
  rarity: string;
  level: number;
  vendor_value: number;
  icon?: string;
  flags: string[];
  chat_link: string;
  details?: {
    type?: string;
    description?: string;
    duration_ms?: number;
    size?: number;
    min_power?: number;
    max_power?: number;
    defense?: number;
    weight_class?: string;
    bonuses?: string[];
    infix_upgrade?: { attributes?: { attribute: string; modifier: number }[]; buff?: { description?: string } };
  };
}
export interface Currency {
  id: number;
  name: string;
  description: string;
  order: number;
  icon: string;
}
export interface Achievement {
  id: number;
  name: string;
  description: string;
  requirement: string;
  locked_text?: string;
  type: string;
  flags: string[];
  icon?: string;
  point_cap?: number;
  tiers: { count: number; points: number }[];
  bits?: { type: string; id?: number; text?: string }[];
}
export interface AchievementCategory {
  id: number;
  name: string;
  description: string;
  order: number;
  icon: string;
  achievements: (number | { id: number })[];
}
export interface AchievementGroup {
  id: string;
  name: string;
  description: string;
  order: number;
  categories: number[];
}
export interface MaterialCategory {
  id: number;
  name: string;
  items: number[];
  order: number;
}
export interface Specialization {
  id: number;
  name: string;
  profession: string;
  elite: boolean;
  icon: string;
  background: string;
}
export interface Fact {
  type?: string;
  text?: string;
  icon?: string;
  value?: number | boolean;
  percent?: number;
  duration?: number;
  distance?: number;
  status?: string;
  description?: string;
  apply_count?: number;
  prefix?: { status?: string };
  hit_count?: number;
  dmg_multiplier?: number;
  source?: string;
  target?: string;
  field_type?: string;
  finisher_type?: string;
}
interface HasFacts {
  facts?: Fact[];
  traited_facts?: (Fact & { requires_trait: number; overrides?: number })[];
}
export interface Skill extends HasFacts {
  id: number;
  name: string;
  description?: string;
  icon: string;
  slot?: string;
  categories?: string[];
}
export interface Trait extends HasFacts {
  id: number;
  name: string;
  description?: string;
  icon: string;
  slot?: string;
  tier?: number;
}
export interface Profession {
  id: string;
  name: string;
  icon: string;
  icon_big: string;
}
export interface Recipe {
  id: number;
  output_item_id?: number;
  output_item_count: number;
  disciplines: string[];
  min_rating: number;
  ingredients: { type: "Item" | "Currency" | "GuildUpgrade"; id: number; count: number }[];
}
export interface Guild {
  id: string;
  name: string;
  tag: string;
}
export interface ItemStat {
  id: number;
  name: string;
}
export interface Skin {
  id: number;
  name: string;
}
export interface Mini {
  id: number;
  name: string;
}
export interface Raid {
  id: string;
  wings: { id: string; events: { id: string; type: string }[] }[];
}
export interface Dungeon {
  id: string;
  paths: { id: string; type: string }[];
}
export interface GameFile {
  id: string;
  icon: string;
}
type Point = [number, number];
export interface FloorMap {
  name: string;
  min_level: number;
  max_level: number;
  label_coord?: Point;
  points_of_interest: Record<string, { name?: string; type: string; coord: Point; chat_link: string; icon?: string }>;
  tasks: Record<string, { objective: string; coord: Point }>;
  skill_challenges: { coord: Point }[];
  mastery_points?: { coord: Point }[];
  sectors: Record<string, { name?: string; coord: Point; bounds: Point[] }>;
}
export interface Floor {
  regions: Record<string, { name: string; maps: Record<string, FloorMap> }>;
}
export interface MapInfo {
  id: number;
  type: string;
}
export interface Price {
  id: number;
  buys: { quantity: number; unit_price: number };
  sells: { quantity: number; unit_price: number };
}

/** A buy order or a listing. Finished ones also say when they went through. */
export interface Transaction {
  id: number;
  item_id: number;
  price: number;
  quantity: number;
  created: string;
  purchased?: string;
}
export interface Delivery {
  coins: number;
  items: { id: number; count: number }[];
}

export interface SnapshotTypes {
  account: Account;
  characters: Character[];
  bank: (ItemStack | null)[];
  sharedInventory: (ItemStack | null)[];
  materials: MaterialStack[];
  wallet: WalletEntry[];
  achievements: AchievementProgress[];
  masteryPoints: MasteryPoints;
  vaultDaily: Vault;
  vaultWeekly: Vault;
  vaultSpecial: Vault;
  mapChests: string[];
  worldBosses: string[];
  dailyCrafting: string[];
  dungeons: string[];
  raids: string[];
  tpBuying: Transaction[];
  tpSelling: Transaction[];
  tpBought: Transaction[];
  tpSold: Transaction[];
  tpDelivery: Delivery;
}
export type SnapshotKind = keyof SnapshotTypes;
