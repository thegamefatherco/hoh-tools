/**
 * Every raw file the extractors read, by feature. This is the copy list for a game update:
 * each name is a file of `hoh-protos/output/<world>/<version>/`:
 *   gamedesign  gamedesign/<name>          → packages/gamedata/gamedesign/<name>
 *   loca        loca/by_prefix/<name>.json → packages/gamedata/loca/<name>.json
 *   startup     startup/<name>             → packages/gamedata/startup/<name>
 *
 * The extractors read through `scripts/lib.ts`, which refuses any file not listed here.
 */
export interface Sources {
  readonly gamedesign: readonly string[];
  readonly loca: readonly string[];
  readonly startup: readonly string[];
}

export type SourceKind = keyof Sources;

export const SOURCE_KINDS = [
  "gamedesign",
  "loca",
  "startup",
] as const satisfies readonly SourceKind[];

export const SOURCES = {
  "battle-text": {
    gamedesign: [],
    loca: ["Base.Abilities", "Base.Relics", "Base.Units"],
    startup: [],
  },
  battles: {
    gamedesign: [
      "BattlefieldLaneDefinitionDTO.json",
      "BattlefieldPresetDefinitionDTO.json",
      "ContinentDefinitionDTO.json",
      "EncounterDefinitionDTO.json",
      "HeroBattleConstantsDefinitionDTO.json",
      "HeroBattleDefinitionDTO.json",
      "HeroBattleWaveDefinitionDTO.json",
      "HeroTierListBattleModeDefinitionDTO.json",
      "HeroUnitColorDefinitionDTO.json",
      "HeroUnitDefinitionDTO.json",
      "RegionDefinitionDTO.json",
    ],
    loca: [
      "Base.Ages",
      "Base.Continents",
      "Base.TreasureHuntDifficulties",
      "Base.World",
    ],
    startup: ["TreasureHuntDifficultiesDTO.json"],
  },
  buildings: {
    gamedesign: ["BuildingDefinitionDTO.json", "CityDefinitionDTO.json"],
    loca: ["Base.Buildings", "Base.BuildingTypes", "Base.Resources"],
    startup: [],
  },
  "city-layout": {
    gamedesign: [
      "BuildingDefinitionDTO.json",
      "CityDefinitionDTO.json",
      "ExpansionDefinitionDTO.json",
    ],
    loca: [],
    startup: [],
  },
  equipment: {
    gamedesign: [
      "EquipmentCapRequirementDTO.json",
      "EquipmentConstantsDefinitionDTO.json",
      "EquipmentMainAttributeValueDefinitionDTO.json",
      "EquipmentProgressionSetupDefinitionDTO.json",
      "EquipmentRecommendationDefinitionDTO.json",
      "EquipmentSaleDefinitionDTO.json",
      "EquipmentSetDefinitionDTO.json",
      "EquipmentSlotTypeDefinitionDTO.json",
      "HeroAwakeningComponentDTO.json",
      "HeroDefinitionDTO.json",
      "HeroStarUpDefinitionDTO.json",
      "HeroTierListDefinitionDTO.json",
      "HeroUnitDefinitionDTO.json",
      "HeroUnitStatFormulaDefinitionDTO.json",
      "UnitStatAttributeDefinitionDTO.json",
    ],
    loca: [
      "Base.EquipmentSets",
      "Base.EquipmentSlotNames",
      "Base.HeroClass",
      "Base.Heroes",
      "Base.Rarities",
      "Base.UnitStats",
      "Base.UnitTypes",
    ],
    startup: [],
  },
  events: {
    gamedesign: ["WoADefinitionDTO.json"],
    loca: [
      "Base.Calendar_components",
      "Base.DailyOfferPanel",
      "Base.EventCalendar",
      "Base.HarborShopPanel",
      "Base.Heroes",
      "Base.IngameEvents",
      "Base.PiggyBanks",
      "Base.UnlockableFeatures",
      "Base.WoA",
    ],
    startup: [],
  },
  negotiation: {
    gamedesign: [
      "NegotiationGameDefinitionDTO.json",
      "NegotiationGameGiftsDefinitionDTO.json",
      "ResourceDefinitionDTO.json",
    ],
    loca: [],
    startup: ["TreasureHuntDifficultiesDTO.json"],
  },
  pantheon: {
    gamedesign: [
      "BattleAbilityDefinitionDTO.json",
      "HeroStarUpDefinitionDTO.json",
      "HeroUnitDefinitionDTO.json",
      "PantheonBlueprintDefinitionDTO.json",
      "PantheonNodeDefinitionDTO.json",
    ],
    loca: [
      "Base.AbilityDescriptions",
      "Base.HeroPanel",
      "Base.PantheonNodes",
      "Base.Resources",
      "Base.UnitStats",
    ],
    startup: [],
  },
  relics: {
    gamedesign: [
      "BattleAbilityDefinitionDTO.json",
      "RelicCostDefinitionDTO.json",
      "RelicDefinitionDTO.json",
    ],
    loca: ["Base.AbilityDescriptions", "Base.Relics"],
    startup: [],
  },
  resources: {
    gamedesign: [
      "BoostDefinitionDTO.json",
      "ResourceDefinitionDTO.json",
      "ReworkedWonderDefinitionDTO.json",
    ],
    loca: ["Base.Buildings", "Base.Resources"],
    startup: [],
  },
  rewards: {
    gamedesign: [
      "AgeDefinitionDTO.json",
      "DynamicActionChangeDefinitionDTO.json",
      "PityDefinitionDTO.json",
      "RelicRewardDTO.json",
      "RewardDefinitionDTO.json",
      "RiftDefinitionDTO.json",
    ],
    loca: [
      "Base.InventoryItems",
      "Base.Relics",
      "Base.Resources",
      "Base.Rifts",
    ],
    startup: [],
  },
} as const satisfies Record<string, Sources>;

export type Feature = keyof typeof SOURCES;

export const FEATURES = Object.keys(SOURCES) as Feature[];

/** The file a listed name is stored as, relative to the package root. */
export const sourceFile = (kind: SourceKind, name: string): string =>
  kind === "loca" ? `loca/${name}.json` : `${kind}/${name}`;
