/**
 * Builds written by players: what they think a hero should wear, pick and fight, and why. They
 * are kept in the browser and exchanged as files. The optimizers don't read them.
 */
import { z } from "zod";

import {
  CLASS_IDS,
  HERO_COLORS,
  HEROES,
  className,
  colorName,
  heroById,
  heroName,
  setById,
  slotAttributes,
  SLOT_IDS,
  unitTypeName,
} from "./data.ts";
import { layerPicks, maxStars, pantheonTree } from "./pantheon.ts";
import type { PantheonPicks } from "./pantheon.ts";
import { canWearRelic, lastRelicStep, relicById } from "./relics.ts";

export const GUIDE_FILE_KIND = "hoh-tools.hero-builds";
export const GUIDE_FILE_VERSION = 1;

/** The most characters of each text, and entries of each list. */
export const GUIDE_LIMITS = {
  comment: 300,
  line: 200,
  lines: 30,
  loadouts: 10,
  matchups: 50,
  name: 60,
  notes: 10_000,
  relics: 8,
} as const;

const UNTITLED = "Untitled build";
const FIRST_LOADOUT = "Main";

export interface SlotTarget {
  /** Accepted main attributes, best first. */
  main: string[];
  /** Wanted sub attributes, most important first. */
  subs: string[];
}

export interface Loadout {
  id: string;
  name: string;
  note: string;
  /** Accepted sets of both slot groups, best first. */
  sets: string[];
  /** Targets by slot; slots without one are left out. */
  slots: Record<string, SlotTarget>;
}

export interface RelicPick {
  /** Relic id. */
  id: string;
  note: string;
  /** Index into the relic's steps. */
  step: number;
}

export const MATCHUP_KINDS = ["class", "color", "unitType", "hero"] as const;
export type MatchupKind = (typeof MATCHUP_KINDS)[number];

export interface MatchupTarget {
  id: string;
  kind: MatchupKind;
}

export interface Matchup extends MatchupTarget {
  comment: string;
}

export interface GuideLine {
  id: string;
  text: string;
}

export const MATCHUP_LISTS = [
  "goodAgainst",
  "weakAgainst",
  "pairedWith",
] as const;
export type MatchupList = (typeof MATCHUP_LISTS)[number];

export const LINE_LISTS = ["pros", "cons"] as const;
export type LineList = (typeof LINE_LISTS)[number];

export interface BuildGuide
  extends Record<MatchupList, Matchup[]>, Record<LineList, GuideLine[]> {
  createdAt: number;
  heroId: string;
  id: string;
  loadouts: Loadout[];
  name: string;
  notes: string;
  pantheon: PantheonPicks;
  /** The first one is the main relic, the others are alternatives. */
  relics: RelicPick[];
  updatedAt: number;
}

const newId = (): string => crypto.randomUUID();

// Names ----------------------------------------------------------------------------------

/** Every unit type of the heroes, sorted by display name. */
export const UNIT_TYPES: readonly string[] = [
  ...new Set(HEROES.map((hero) => hero.unitType)),
].toSorted((left, right) =>
  unitTypeName(left).localeCompare(unitTypeName(right))
);

const MATCHUP_IDS: Readonly<Record<MatchupKind, ReadonlySet<string>>> = {
  class: new Set(CLASS_IDS),
  color: new Set(HERO_COLORS),
  hero: new Set(HEROES.map((hero) => hero.id)),
  unitType: new Set(UNIT_TYPES),
};

const MATCHUP_NAMES: Readonly<Record<MatchupKind, (id: string) => string>> = {
  class: className,
  color: colorName,
  hero: heroName,
  unitType: unitTypeName,
};

export const matchupName = ({ id, kind }: MatchupTarget): string =>
  MATCHUP_NAMES[kind](id);

export const matchupKey = ({ id, kind }: MatchupTarget): string =>
  `${kind}:${id}`;

/** What is shown for a build without a name. */
export const guideName = (guide: BuildGuide): string =>
  guide.name.trim() === "" ? UNTITLED : guide.name.trim();

// Creating and editing -------------------------------------------------------------------

export const createLoadout = (name: string): Loadout => ({
  id: newId(),
  name,
  note: "",
  sets: [],
  slots: {},
});

export const copyLoadout = (loadout: Loadout): Loadout => ({
  ...structuredClone(loadout),
  id: newId(),
  name: `${loadout.name} copy`.slice(0, GUIDE_LIMITS.name).trim(),
});

export const createLine = (text: string): GuideLine => ({ id: newId(), text });

export const createGuide = (
  heroId: string,
  now: number = Date.now()
): BuildGuide => ({
  cons: [],
  createdAt: now,
  goodAgainst: [],
  heroId,
  id: newId(),
  loadouts: [createLoadout(FIRST_LOADOUT)],
  name: "",
  notes: "",
  pairedWith: [],
  pantheon: {},
  pros: [],
  relics: [],
  updatedAt: now,
  weakAgainst: [],
});

export const copyGuide = (
  guide: BuildGuide,
  now: number = Date.now()
): BuildGuide => ({
  ...structuredClone(guide),
  createdAt: now,
  id: newId(),
  name: `${guideName(guide)} copy`.slice(0, GUIDE_LIMITS.name).trim(),
  updatedAt: now,
});

const EMPTY_TARGET: SlotTarget = { main: [], subs: [] };

export const slotTarget = (loadout: Loadout, slot: string): SlotTarget =>
  loadout.slots[slot] ?? EMPTY_TARGET;

/** The loadout with a slot's target; an empty target is left out. */
export const setSlotTarget = (
  loadout: Loadout,
  slot: string,
  target: SlotTarget
): Loadout => {
  const slots = Object.fromEntries(
    Object.entries(loadout.slots).filter(([id]) => id !== slot)
  );
  if (target.main.length > 0 || target.subs.length > 0) {
    slots[slot] = target;
  }
  return { ...loadout, slots };
};

/** True when a loadout says nothing yet. */
export const isEmptyLoadout = (loadout: Loadout): boolean =>
  loadout.note.trim() === "" &&
  loadout.sets.length === 0 &&
  Object.keys(loadout.slots).length === 0;

// Reading --------------------------------------------------------------------------------

/** Counts what was left out while reading, to tell the player. */
interface Losses {
  count: number;
}

const unknownList = z.array(z.unknown());
const unknownRecord = z.record(z.string(), z.unknown());

const headSchema = z.object({
  createdAt: z.number().optional(),
  heroId: z.string(),
  id: z.string().min(1).optional(),
  updatedAt: z.number().optional(),
});
const loadoutSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.unknown().optional(),
  note: z.unknown().optional(),
  sets: z.unknown().optional(),
  slots: z.unknown().optional(),
});
const relicSchema = z.object({
  id: z.string(),
  note: z.unknown().optional(),
  step: z.number().int().min(0),
});
const matchupSchema = z.object({
  comment: z.unknown().optional(),
  id: z.string(),
  kind: z.enum(MATCHUP_KINDS),
});
const lineSchema = z.object({
  id: z.string().min(1).optional(),
  text: z.string(),
});
const slotSchema = z.object({
  main: z.unknown().optional(),
  subs: z.unknown().optional(),
});

const readText = (value: unknown, max: number, losses: Losses): string => {
  if (value === undefined) {
    return "";
  }
  if (typeof value !== "string") {
    losses.count += 1;
    return "";
  }
  if (value.length > max) {
    losses.count += 1;
  }
  return value.slice(0, max);
};

/** Reads a list entry by entry; entries `read` refuses, repeated ones and extra ones are left out. */
const readList = <T>(
  value: unknown,
  losses: Losses,
  {
    keyOf,
    max,
    read,
  }: {
    keyOf: (entry: T) => string;
    max: number;
    read: (entry: unknown) => T | null;
  }
): T[] => {
  if (value === undefined) {
    return [];
  }
  const entries = unknownList.safeParse(value);
  if (!entries.success) {
    losses.count += 1;
    return [];
  }
  const list: T[] = [];
  const seen = new Set<string>();
  for (const raw of entries.data) {
    const entry = list.length < max ? read(raw) : null;
    if (entry === null || seen.has(keyOf(entry))) {
      losses.count += 1;
    } else {
      seen.add(keyOf(entry));
      list.push(entry);
    }
  }
  return list;
};

const readIds = (
  value: unknown,
  losses: Losses,
  isKnown: (id: string) => boolean
): string[] =>
  readList<string>(value, losses, {
    keyOf: (id) => id,
    max: Number.POSITIVE_INFINITY,
    read: (id) => (typeof id === "string" && isKnown(id) ? id : null),
  });

const readRecord = (
  value: unknown,
  losses: Losses
): Record<string, unknown> => {
  if (value === undefined) {
    return {};
  }
  const record = unknownRecord.safeParse(value);
  if (!record.success) {
    losses.count += 1;
    return {};
  }
  return record.data;
};

const readSlots = (
  value: unknown,
  losses: Losses
): Record<string, SlotTarget> => {
  const slots: Record<string, SlotTarget> = {};
  for (const [slot, raw] of Object.entries(readRecord(value, losses))) {
    const parsed = slotSchema.safeParse(raw);
    if (!parsed.success || !SLOT_IDS.includes(slot)) {
      losses.count += 1;
    } else {
      const { main, sub } = slotAttributes(slot);
      const target = {
        main: readIds(parsed.data.main, losses, (id) => main.includes(id)),
        subs: readIds(parsed.data.subs, losses, (id) => sub.includes(id)),
      };
      if (target.main.length > 0 || target.subs.length > 0) {
        slots[slot] = target;
      }
    }
  }
  return slots;
};

const readLoadout = (raw: unknown, losses: Losses): Loadout | null => {
  const parsed = loadoutSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }
  const { id, name, note, sets, slots } = parsed.data;
  return {
    id: id ?? newId(),
    name: readText(name, GUIDE_LIMITS.name, losses),
    note: readText(note, GUIDE_LIMITS.comment, losses),
    sets: readIds(sets, losses, (set) => setById(set) !== undefined),
    slots: readSlots(slots, losses),
  };
};

const readRelic = (
  raw: unknown,
  classId: string,
  losses: Losses
): RelicPick | null => {
  const parsed = relicSchema.safeParse(raw);
  const relic = parsed.success ? relicById(parsed.data.id) : undefined;
  if (
    !parsed.success ||
    relic === undefined ||
    !canWearRelic(relic, classId) ||
    parsed.data.step > lastRelicStep(relic)
  ) {
    return null;
  }
  return {
    id: relic.id,
    note: readText(parsed.data.note, GUIDE_LIMITS.comment, losses),
    step: parsed.data.step,
  };
};

const readMatchup = (raw: unknown, losses: Losses): Matchup | null => {
  const parsed = matchupSchema.safeParse(raw);
  if (!parsed.success || !MATCHUP_IDS[parsed.data.kind].has(parsed.data.id)) {
    return null;
  }
  const { comment, id, kind } = parsed.data;
  return {
    comment: readText(comment, GUIDE_LIMITS.comment, losses),
    id,
    kind,
  };
};

/** An empty line is kept: it may be one the player is rewriting. */
const readLine = (raw: unknown, losses: Losses): GuideLine | null => {
  const parsed = lineSchema.safeParse(raw);
  return parsed.success
    ? {
        id: parsed.data.id ?? newId(),
        text: readText(parsed.data.text, GUIDE_LIMITS.line, losses),
      }
    : null;
};

/** Keeps the nodes the hero can have, up to each layer's limit. */
const readPantheon = (
  value: unknown,
  heroId: string,
  losses: Losses
): PantheonPicks => {
  const raw = readRecord(value, losses);
  const picks: Record<string, number> = {};
  const layers = pantheonTree(heroId).filter(
    ({ minRarity }) => minRarity <= maxStars(heroId)
  );
  for (const layer of layers) {
    for (const node of layer.nodes) {
      const level = raw[node.id];
      if (
        typeof level === "number" &&
        Number.isInteger(level) &&
        level > 0 &&
        level <= node.maxLevel &&
        layerPicks(layer, picks) + level <= layer.maxPicks
      ) {
        picks[node.id] = level;
      }
    }
  }
  losses.count += Object.keys(raw).length - Object.keys(picks).length;
  return picks;
};

type GuideReading =
  | { dropped: number; guide: BuildGuide; ok: true }
  | { heroId: string | null; ok: false };

/** Reads one build, leaving out the parts the game doesn't have. Without a known hero it fails. */
const readGuide = (value: unknown, now: number): GuideReading => {
  const head = headSchema.safeParse(value);
  const fields = unknownRecord.safeParse(value);
  if (!head.success || !fields.success) {
    return { heroId: null, ok: false };
  }
  const { createdAt = now, heroId, id, updatedAt = createdAt } = head.data;
  const hero = heroById(heroId);
  if (hero === undefined) {
    return { heroId, ok: false };
  }
  const raw = fields.data;
  const losses: Losses = { count: 0 };
  const matchups = (list: MatchupList): Matchup[] =>
    readList<Matchup>(raw[list], losses, {
      keyOf: matchupKey,
      max: GUIDE_LIMITS.matchups,
      read: (entry) => readMatchup(entry, losses),
    });
  const lines = (list: LineList): GuideLine[] =>
    readList<GuideLine>(raw[list], losses, {
      keyOf: (line) => line.id,
      max: GUIDE_LIMITS.lines,
      read: (entry) => readLine(entry, losses),
    });
  const guide: BuildGuide = {
    cons: lines("cons"),
    createdAt,
    goodAgainst: matchups("goodAgainst"),
    heroId,
    id: id ?? newId(),
    loadouts: readList<Loadout>(raw.loadouts, losses, {
      keyOf: (loadout) => loadout.id,
      max: GUIDE_LIMITS.loadouts,
      read: (entry) => readLoadout(entry, losses),
    }),
    name: readText(raw.name, GUIDE_LIMITS.name, losses),
    notes: readText(raw.notes, GUIDE_LIMITS.notes, losses),
    pairedWith: matchups("pairedWith"),
    pantheon: readPantheon(raw.pantheon, heroId, losses),
    pros: lines("pros"),
    relics: readList<RelicPick>(raw.relics, losses, {
      keyOf: (relic) => relic.id,
      max: GUIDE_LIMITS.relics,
      read: (entry) => readRelic(entry, hero.class, losses),
    }),
    updatedAt,
    weakAgainst: matchups("weakAgainst"),
  };
  return { dropped: losses.count, guide, ok: true };
};

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

// Saved list -----------------------------------------------------------------------------

export interface SavedGuides {
  guides: BuildGuide[];
  /** Saved entries that can't be read, kept as they are so that saving doesn't lose them. */
  unread: unknown[];
}

/** Reads the saved builds, whatever was saved. */
export const parseGuides = (text: string | null): SavedGuides => {
  const list = unknownList.safeParse(text === null ? [] : parseJson(text));
  const saved: SavedGuides = { guides: [], unread: [] };
  for (const entry of list.success ? list.data : []) {
    const reading = readGuide(entry, 0);
    if (reading.ok) {
      saved.guides.push(reading.guide);
    } else {
      saved.unread.push(entry);
    }
  }
  return saved;
};

export const serializeGuides = ({ guides, unread }: SavedGuides): string =>
  JSON.stringify([...guides, ...unread]);

// Files ----------------------------------------------------------------------------------

const fileSchema = z.object({
  builds: unknownList,
  kind: z.literal(GUIDE_FILE_KIND),
  version: z.number(),
});

/** The file for one or more builds. Their ids stay local. */
export const serializeGuideFile = (guides: readonly BuildGuide[]): string =>
  JSON.stringify(
    {
      builds: guides.map(({ id: _id, ...guide }) => guide),
      kind: GUIDE_FILE_KIND,
      version: GUIDE_FILE_VERSION,
    },
    null,
    2
  );

export type GuideFileResult =
  | {
      /** Parts of the builds left out because the game doesn't have them, or not there. */
      dropped: number;
      guides: BuildGuide[];
      ok: true;
      /** Builds left out: damaged, or for a hero the tool doesn't know. */
      skipped: number;
    }
  | { error: string; ok: false };

const fail = (error: string): GuideFileResult => ({ error, ok: false });

/** Reads a file of builds. Every build gets a fresh id, so an import never replaces one. */
export const parseGuideFile = (
  text: string,
  now: number = Date.now()
): GuideFileResult => {
  const json = parseJson(text);
  if (json === undefined) {
    return fail("it isn't a valid JSON file");
  }
  const file = fileSchema.safeParse(json);
  if (!file.success) {
    return fail("it isn't a file of hero builds");
  }
  if (file.data.version > GUIDE_FILE_VERSION) {
    return fail("it was made by a newer version of HoH Tools");
  }
  if (file.data.builds.length === 0) {
    return fail("it has no builds");
  }
  const guides: BuildGuide[] = [];
  let dropped = 0;
  let skipped = 0;
  let unknownHero: string | null = null;
  for (const entry of file.data.builds) {
    const reading = readGuide(entry, now);
    if (reading.ok) {
      guides.push({ ...reading.guide, id: newId() });
      dropped += reading.dropped;
    } else {
      skipped += 1;
      unknownHero ??= reading.heroId;
    }
  }
  if (guides.length === 0) {
    return fail(
      unknownHero === null
        ? "its builds are damaged"
        : `it is for an unknown hero, “${unknownHero}”`
    );
  }
  return { dropped, guides, ok: true, skipped };
};

const NON_SLUG = /[^a-z0-9]+/gu;
const EDGE_DASHES = /^-+|-+$/gu;
const ACCENTS = /\p{Diacritic}/gu;

const slug = (text: string): string =>
  text
    .normalize("NFD")
    .replaceAll(ACCENTS, "")
    .toLowerCase()
    .replaceAll(NON_SLUG, "-")
    .replaceAll(EDGE_DASHES, "");

/** "hoh-build-william-tell-boss-killer.json", or "hoh-builds.json" for several. */
export const guideFileName = (guides: readonly BuildGuide[]): string => {
  const [guide, ...others] = guides;
  if (guide === undefined || others.length > 0) {
    return "hoh-builds.json";
  }
  const parts = [
    "hoh-build",
    slug(heroName(guide.heroId)),
    slug(guideName(guide)),
  ].filter((part) => part !== "");
  return `${parts.join("-")}.json`;
};
