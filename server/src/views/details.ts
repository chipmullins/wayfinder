import { iconUrl } from "../gw2/icons.js";
import type { Fact, Item, Skill, Trait } from "../gw2/types.js";

export interface ItemDetails {
  attributes: { name: string; value: string }[];
  effects: string[];
  /** Rune bonuses, in the order they unlock. */
  bonuses: string[];
  notes: string[];
}

export interface FactView {
  icon: string | null;
  text: string;
  value: string | null;
  note?: string;
}

/** Game text comes with colour tags and line breaks meant for the game client. */
export const plainText = (text = "") =>
  text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?c[^>]*>/gi, "")
    .trim();

export const spaced = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2");

// The API still uses the names these attributes had in development.
const ATTRIBUTES: Record<string, string> = {
  CritDamage: "Ferocity",
  ConditionDuration: "Expertise",
  BoonDuration: "Concentration",
  Healing: "Healing Power",
};
const attributeName = (name: string) => ATTRIBUTES[name] ?? spaced(name);

const decimal = (value: number, digits = 2) => value.toLocaleString("en-US", { maximumFractionDigits: digits });

function duration(seconds: number): string {
  if (seconds < 60) return `${decimal(seconds)}s`;
  const minutes = seconds / 60;
  return minutes < 60 ? `${decimal(minutes, 1)}m` : `${decimal(minutes / 60, 1)}h`;
}

const lines = (text: string | undefined) =>
  plainText(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

function bindingNote(flags: string[], binding?: string, boundTo?: string): string | null {
  if (binding === "Character") return boundTo ? `Soulbound to ${boundTo}` : "Soulbound";
  if (binding === "Account") return "Account bound";
  if (flags.includes("SoulbindOnAcquire")) return "Soulbound on acquire";
  if (flags.includes("AccountBound")) return "Account bound on acquire";
  if (flags.includes("SoulBindOnUse")) return "Soulbound on use";
  if (flags.includes("AccountBindOnUse")) return "Account bound on use";
  return null;
}

/** `chosen` holds the attributes of gear whose stats the player picked, which the item itself doesn't list. */
export function itemDetails(
  item: Item | undefined,
  { chosen, binding, boundTo }: { chosen?: Record<string, number>; binding?: string; boundTo?: string } = {},
): ItemDetails {
  const details = item?.details ?? {};
  const infix = details.infix_upgrade;
  const attributes: ItemDetails["attributes"] = [];
  if (details.max_power)
    attributes.push({
      name: "Weapon strength",
      value: `${decimal(details.min_power ?? 0)} to ${decimal(details.max_power)}`,
    });
  if (details.defense) attributes.push({ name: "Defense", value: decimal(details.defense) });

  // Sigils and infusions describe the same bonus in words, so listing both would repeat it.
  const effects = [...lines(infix?.buff?.description), ...lines(details.description)];
  const isUpgrade = item?.type === "UpgradeComponent";
  if (chosen) {
    // Postgres doesn't keep the order of JSON keys, so put the main attribute first again.
    for (const [name, value] of Object.entries(chosen).sort((a, b) => b[1] - a[1]))
      attributes.push({ name: attributeName(name), value: `+${value}` });
  } else if (!isUpgrade || !effects.length) {
    for (const { attribute, modifier } of infix?.attributes ?? [])
      attributes.push({ name: attributeName(attribute), value: `+${modifier}` });
  }

  const flags = item?.flags ?? [];
  return {
    attributes,
    effects: isUpgrade || !infix ? effects : lines(details.description),
    bonuses: (details.bonuses ?? []).map(plainText),
    notes: [
      details.duration_ms ? `Lasts ${duration(details.duration_ms / 1000)}` : null,
      details.weight_class && details.weight_class !== "Clothing" ? `${details.weight_class} armor` : null,
      details.size ? `${details.size} slots` : null,
      flags.includes("Unique") ? "Unique" : null,
      bindingNote(flags, binding, boundTo),
    ].filter((note) => note !== null),
  };
}

function factView(fact: Fact): FactView | null {
  const text = plainText(fact.text);
  const view = (label: string, value: string | null = null) =>
    label ? { icon: iconUrl(fact.icon), text: label, value } : null;
  const amount =
    fact.value === undefined ? null : typeof fact.value === "number" ? decimal(fact.value) : String(fact.value);
  switch (fact.type) {
    case "Buff":
    case "PrefixedBuff": {
      const status = [fact.prefix?.status, fact.status].filter(Boolean).join(" ") || text;
      const stacks = fact.apply_count && fact.apply_count > 1 ? `${fact.apply_count}× ` : "";
      return {
        icon: iconUrl(fact.icon),
        text: `${stacks}${status}`,
        value: fact.duration ? duration(fact.duration) : null,
        note: plainText(fact.description) || undefined,
      };
    }
    case "Damage": {
      const hits = fact.hit_count && fact.hit_count > 1 ? ` (${fact.hit_count} hits)` : "";
      return view(
        `${text || "Damage"}${hits}`,
        fact.dmg_multiplier ? `${decimal(fact.dmg_multiplier * (fact.hit_count ?? 1))}× power` : null,
      );
    }
    case "AttributeAdjust":
      // A heal's amount uses this type too, and isn't a bonus to an attribute.
      return view(
        text || attributeName(fact.target ?? ""),
        amount && (Number(fact.value) > 0 && !/^heal/i.test(text) ? `+${amount}` : amount),
      );
    case "BuffConversion":
      return view(
        `${attributeName(fact.source ?? "")} to ${attributeName(fact.target ?? "")}`,
        fact.percent === undefined ? null : `${decimal(fact.percent)}%`,
      );
    case "ComboField":
      return view(text || "Combo field", fact.field_type ?? null);
    case "ComboFinisher":
      return view(
        text || "Combo finisher",
        [spaced(fact.finisher_type ?? ""), fact.percent && fact.percent < 100 ? `${fact.percent}%` : ""]
          .filter(Boolean)
          .join(", ") || null,
      );
    case "Recharge":
      return view(text || "Recharge", typeof fact.value === "number" ? duration(fact.value) : null);
    case "Time":
    case "Duration":
      return view(text || "Duration", fact.duration === undefined ? null : duration(fact.duration));
    case "Percent":
      return view(text, fact.percent === undefined ? null : `${decimal(fact.percent)}%`);
    case "Distance":
    case "Radius":
      return view(text || "Radius", fact.distance === undefined ? null : decimal(fact.distance));
    case "StunBreak":
      return view("Breaks stun");
    case "Unblockable":
      return view(text || "Unblockable");
    default:
      return view(
        text,
        fact.percent !== undefined ? `${decimal(fact.percent)}%` : typeof fact.value === "boolean" ? null : amount,
      );
  }
}

/** Facts for a skill or trait, with the changes made by the traits picked in the same build. */
export function facts(
  { facts: base = [], traited_facts: traited = [] }: Pick<Skill, "facts" | "traited_facts">,
  traits: Set<number>,
): FactView[] {
  const list: Fact[] = [...base];
  for (const fact of traited) {
    if (!traits.has(fact.requires_trait)) continue;
    if (fact.overrides !== undefined && fact.overrides < base.length) list[fact.overrides] = fact;
    else list.push(fact);
  }
  const recharge = list.filter((fact) => fact.type === "Recharge");
  const views = new Map<string, FactView>();
  for (const fact of [...recharge, ...list.filter((other) => other.type !== "Recharge")]) {
    const view = factView(fact);
    if (!view) continue;
    // The API lists a fact once per game mode when they differ, without saying which is which.
    const same = views.get(view.text);
    if (!same) views.set(view.text, view);
    else if (view.value && !same.value?.split(" / ").includes(view.value))
      same.value = same.value ? `${same.value} / ${view.value}` : view.value;
  }
  return [...views.values()];
}

export function skillKind(skill: Skill): string {
  const slot = skill.slot?.replace(/_\d$/, "");
  const kind = slot ? `${spaced(slot)} skill` : "Skill";
  return [kind, ...(skill.categories ?? []).map(spaced)].join(", ");
}

const TIERS = ["Adept", "Master", "Grandmaster"];
export const traitKind = (trait: Trait) => `${TIERS[(trait.tier ?? 0) - 1] ?? trait.slot ?? ""} trait`.trim();
