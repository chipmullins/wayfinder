import { guild, lookup } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import type { BuildTab, Character, EquipmentPiece } from "../gw2/types.js";
import { itemView, plainText, spaced, stackView } from "./items.js";

const present = <T>(value: T | null | undefined): value is T => value != null;

const specializationIds = (tabs: BuildTab[]) => tabs.flatMap((tab) => tab.build.specializations.map((s) => s.id)).filter(present);

export async function characterList(characters: Character[]) {
  const active = (character: Character) => (character.build_tabs ?? []).filter((tab) => tab.is_active);
  const [professions, specializations] = await Promise.all([
    lookup("professions", characters.map((c) => c.profession)),
    lookup("specializations", characters.flatMap((c) => specializationIds(active(c)))),
  ]);
  return characters
    .map((character) => {
      const elite = specializationIds(active(character))
        .map((id) => specializations.get(String(id)))
        .find((spec) => spec?.elite);
      return {
        name: character.name,
        level: character.level,
        race: character.race,
        profession: character.profession,
        specialization: elite?.name ?? null,
        icon: iconUrl(elite?.icon) ?? iconUrl(professions.get(character.profession)?.icon_big),
        age: character.age,
      };
    })
    .sort((a, b) => b.age - a.age);
}

const SLOT_ORDER = [
  "Helm", "Shoulders", "Coat", "Gloves", "Leggings", "Boots",
  "WeaponA1", "WeaponA2", "WeaponB1", "WeaponB2",
  "Backpack", "Accessory1", "Accessory2", "Amulet", "Ring1", "Ring2", "Relic",
  "HelmAquatic", "WeaponAquaticA", "WeaponAquaticB",
];
const SLOT_NAMES: Record<string, string> = {
  WeaponA1: "Main hand", WeaponA2: "Off hand", WeaponB1: "Main hand, set 2", WeaponB2: "Off hand, set 2",
  Backpack: "Back", Accessory1: "Accessory", Accessory2: "Accessory 2", Ring1: "Ring", Ring2: "Ring 2",
  HelmAquatic: "Breather", WeaponAquaticA: "Aquatic weapon", WeaponAquaticB: "Aquatic weapon 2",
};
const slotRank = (slot = "") => {
  const rank = SLOT_ORDER.indexOf(slot);
  return rank < 0 ? SLOT_ORDER.length : rank;
};

export async function characterDetail(character: Character) {
  const gearTabs = character.equipment_tabs?.length
    ? character.equipment_tabs
    : [{ tab: 1, name: "", is_active: true, equipment: character.equipment ?? [] }];
  const builds = character.build_tabs ?? [];
  const bags = (character.bags ?? []).filter(present);

  const pieces = gearTabs.flatMap((tab) => tab.equipment);
  const itemIds = [
    ...pieces.flatMap((piece) => [piece.id, ...(piece.upgrades ?? []), ...(piece.infusions ?? [])]),
    ...bags.flatMap((bag) => [bag.id, ...bag.inventory.filter(present).map((slot) => slot.id)]),
  ];
  const skillIds = builds.flatMap(({ build }) => [build.skills.heal, ...build.skills.utilities, build.skills.elite]).filter(present);
  const traitIds = builds.flatMap(({ build }) => build.specializations.flatMap((s) => s.traits ?? [])).filter(present);

  const [summary, items, stats, skills, traits, specializations, represented] = await Promise.all([
    characterList([character]),
    lookup("items", itemIds),
    lookup("itemstats", pieces.flatMap((piece) => piece.stats?.id ?? [])),
    lookup("skills", skillIds),
    lookup("traits", traitIds),
    lookup("specializations", specializationIds(builds)),
    character.guild ? guild(character.guild) : null,
  ]);

  const gearView = (piece: EquipmentPiece) => ({
    ...itemView(piece.id, items.get(String(piece.id))),
    slot: SLOT_NAMES[piece.slot ?? ""] ?? spaced(piece.slot ?? "Gear"),
    stats: stats.get(String(piece.stats?.id))?.name || null,
    upgrades: [...(piece.upgrades ?? []), ...(piece.infusions ?? [])].map((id) => itemView(id, items.get(String(id))).name),
  });
  const ability = (entry: { name: string; description?: string; icon: string } | undefined) =>
    entry ? { name: entry.name, description: plainText(entry.description), icon: iconUrl(entry.icon) } : null;

  return {
    ...summary[0]!,
    deaths: character.deaths,
    created: character.created,
    guild: represented ? `[${represented.tag}] ${represented.name}` : null,
    crafting: (character.crafting ?? []).map(({ discipline, rating, active }) => ({ discipline, rating, active })),
    equipment: gearTabs.map((tab) => ({
      tab: tab.tab,
      name: tab.name,
      active: tab.is_active,
      items: [...tab.equipment].sort((a, b) => slotRank(a.slot) - slotRank(b.slot)).map(gearView),
    })),
    builds: builds.map(({ tab, is_active, build }) => ({
      tab,
      name: build.name,
      active: is_active,
      skills: [build.skills.heal, ...build.skills.utilities, build.skills.elite].map((id) => (id ? ability(skills.get(String(id))) : null)),
      specializations: build.specializations.flatMap(({ id, traits: chosen }) => {
        const spec = specializations.get(String(id));
        if (!spec) return [];
        return [{
          name: spec.name,
          elite: spec.elite,
          icon: iconUrl(spec.icon),
          traits: (chosen ?? []).map((trait) => (trait ? ability(traits.get(String(trait))) : null)),
        }];
      }),
    })),
    bags: bags.map((bag) => ({
      name: itemView(bag.id, items.get(String(bag.id))).name,
      size: bag.size,
      slots: bag.inventory.map((slot) => slot && stackView(slot, items)),
    })),
  };
}
