/**
 * The player's items and heroes in a serialisable form (plain JSON, no bigint), with ids stripped
 * of their prefixes like the game data. Converters accept both the protobuf-ts messages from
 * `@hoh-tools/protobufs` (int64 as bigint) and their proto JSON form (int64 as string).
 */

/** One sub attribute; locked ones are already known by attribute, with no roll yet. */
export interface OwnedSub {
  /** Attribute id: "CritChance", "AttackBonus". */
  attr: string;
  /** Roll in [0, 1], a fraction of the attribute's sub maximum; 0 while locked. */
  rolled: number;
  /** Item level that unlocks it. */
  unlockAt: number;
  unlocked: boolean;
}

export interface OwnedItem {
  /** Hero wearing it, or null when it is in the inventory. */
  heroId: string | null;
  /** The item's int64 id as a decimal string. */
  id: string;
  level: number;
  /** Main attribute id: "Attack", "MaxHitPointsBonus". */
  main: string;
  /** 2 Uncommon, 3 Rare, 4 Epic, 5 Legendary. */
  rarity: number;
  set: string;
  slot: string;
  subs: OwnedSub[];
}

export interface OwnedHero {
  ascension: number;
  awakening: number;
  id: string;
  level: number;
  /** Star-up definition ("WilliamTellLegendary") once the hero is starred up. */
  starUpId: string | null;
}

/** int64 as protobuf-ts gives it (bigint) or as proto JSON does (string). */
export type Int64Like = bigint | number | string;

export interface FixedPointLike {
  raw_value?: Int64Like;
}

export interface StatBoostLike {
  value?: FixedPointLike;
}

export interface EquipmentSubAttributeLike {
  rolled_value?: number;
  stat_boost?: StatBoostLike;
  unit_stat_attribute_definition_id?: string;
  unlocked?: boolean;
  unlocked_at_level?: number;
}

/** The fields of `EquipmentDTO` the advisor reads. */
export interface EquipmentDtoLike {
  equipment_rarity_definition_id: string;
  equipment_set_definition_id: string;
  equipment_slot_type_definition_id: string;
  equipped_on_hero_definition_id?: string;
  id: Int64Like;
  level?: number;
  main_attribute?: {
    stat_boost?: StatBoostLike;
    unit_stat_attribute_definition_id?: string;
  };
  sub_attributes?: readonly EquipmentSubAttributeLike[];
}

/** The fields of `HeroDTO` the advisor reads. */
export interface HeroDtoLike {
  ascension_level?: number;
  awakening_level?: number;
  hero_definition_id: string;
  level?: number;
  star_up_definition_id?: string;
}

/** Game fixed point numbers are 16.16: `raw_value / 65536`. */
export const FIXED_POINT_ONE = 65_536;

export const fixed = (raw?: Int64Like): number =>
  Number(raw ?? 0) / FIXED_POINT_ONE;

/** "equipment_set.Maori" -> "Maori"; ids without a prefix stay as they are. */
export const stripPrefix = (id: string): string =>
  id.slice(id.indexOf(".") + 1);

/** "equipment_rarity.3" -> 3. */
export const rarityOf = (id: string): number =>
  Number(id.slice(id.lastIndexOf(".") + 1));

const orNull = (id: string | undefined): string | null =>
  id === undefined || id === "" ? null : stripPrefix(id);

export const itemFromDto = (dto: EquipmentDtoLike): OwnedItem => ({
  heroId: orNull(dto.equipped_on_hero_definition_id),
  id: String(dto.id),
  level: dto.level ?? 0,
  main: stripPrefix(
    dto.main_attribute?.unit_stat_attribute_definition_id ?? ""
  ),
  rarity: rarityOf(dto.equipment_rarity_definition_id),
  set: stripPrefix(dto.equipment_set_definition_id),
  slot: stripPrefix(dto.equipment_slot_type_definition_id),
  subs: (dto.sub_attributes ?? []).map((sub): OwnedSub => ({
    attr: stripPrefix(sub.unit_stat_attribute_definition_id ?? ""),
    rolled: sub.rolled_value ?? 0,
    unlockAt: sub.unlocked_at_level ?? 0,
    unlocked: sub.unlocked ?? false,
  })),
});

export const heroFromDto = (dto: HeroDtoLike): OwnedHero => ({
  ascension: dto.ascension_level ?? 0,
  awakening: dto.awakening_level ?? 0,
  id: stripPrefix(dto.hero_definition_id),
  level: dto.level ?? 0,
  starUpId: orNull(dto.star_up_definition_id),
});
