import {
  AGE_IDS,
  ageLabel,
  ageOrder,
  displayName,
  splitCamel,
} from "./data.ts";
import type { RawBuilding } from "./data.ts";

/**
 * A small filter language for building lists:
 * `level:>=12 level:<30 type:farm,home -era:byz size:3x3 is:water premium`.
 * Clauses are AND'd, comma values are OR'd, a leading `-` negates a token, and the colon is
 * optional before an operator (`level<30`). Anything else is a plain word matched on the name.
 */

export type QueryOp = "=" | "<" | "<=" | ">" | ">=";
export type QueryKey = "age" | "is" | "level" | "size" | "type";

export interface QueryClause {
  key: QueryKey;
  negate: boolean;
  op: QueryOp;
  values: string[];
}

export interface QueryWord {
  negate: boolean;
  text: string;
}

export interface ParsedQuery {
  clauses: QueryClause[];
  /** Human-readable problems: unknown keys or values that cannot be read. */
  errors: string[];
  words: QueryWord[];
}

export interface QueryContext {
  /** Pinned instances of the row the building belongs to. */
  pinned?: number;
}

const KEY_ALIASES: Readonly<Record<string, QueryKey>> = {
  age: "age",
  era: "age",
  is: "is",
  kind: "type",
  level: "level",
  lv: "level",
  size: "size",
  t: "type",
  type: "type",
};

/** Words players use for a building type, normalised (lower case, no separators). */
const TYPE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  barrack: ["barracks"],
  culture: ["culturesite"],
  decoration: ["culturesite"],
  hall: ["cityhall"],
  house: ["home"],
  military: ["barracks"],
  pier: ["fishingpier", "pier"],
  townhall: ["cityhall"],
};

const IS_VALUES = new Set(["culture", "pinned", "water"]);
const ORDERED_KEYS = new Set<QueryKey>(["age", "level"]);

const TOKEN =
  /^(?<negate>-)?(?<key>[a-z]+)(?<colon>:)?(?<op><=|>=|<|>|=)?(?<value>.*)$/iu;
const SIZE = /^(?<first>\d+)[x×*](?<second>\d+)$/iu;
const SEPARATORS = /[\s_\-.]/gu;
const WHITESPACE = /\s+/u;
const PLURAL = /s$/u;

const normalize = (text: string): string =>
  text.toLowerCase().replaceAll(SEPARATORS, "");

const asWord = (token: string): QueryWord =>
  token.startsWith("-") && token.length > 1
    ? { negate: true, text: token.slice(1).toLowerCase() }
    : { negate: false, text: token.toLowerCase() };

/** The age id a value names, by prefix of the id or the label ("byz", "lategothic"). */
const resolveAge = (value: string): string | undefined =>
  AGE_IDS.find(
    (age) =>
      normalize(age).startsWith(value) ||
      normalize(ageLabel(age)).startsWith(value)
  );

const valueError = (clause: QueryClause): string | null => {
  if (clause.op !== "=" && !ORDERED_KEYS.has(clause.key)) {
    return `"${clause.key}" takes no ${clause.op} comparison`;
  }
  for (const value of clause.values) {
    if (clause.key === "level" && !Number.isFinite(Number(value))) {
      return `"${value}" is not a level`;
    }
    if (clause.key === "size" && !SIZE.test(value)) {
      return `"${value}" is not a size like 3x3`;
    }
    if (clause.key === "is" && !IS_VALUES.has(value)) {
      return `"is:${value}" is unknown (try is:water, is:pinned, is:culture)`;
    }
    if (clause.key === "age" && clause.op !== "=" && !resolveAge(value)) {
      return `"${value}" is not an age`;
    }
  }
  return null;
};

export const parseQuery = (text: string): ParsedQuery => {
  const query: ParsedQuery = { clauses: [], errors: [], words: [] };
  for (const token of text.trim().split(WHITESPACE)) {
    if (token === "" || token === "-") {
      continue;
    }
    const groups = TOKEN.exec(token)?.groups;
    const hasOperator = Boolean(groups?.colon ?? groups?.op);
    const key = KEY_ALIASES[groups?.key?.toLowerCase() ?? ""];
    if (!groups || !hasOperator) {
      query.words.push(asWord(token));
      continue;
    }
    if (key === undefined) {
      if (groups.colon) {
        query.errors.push(`Unknown filter "${groups.key}:"`);
      } else {
        query.words.push(asWord(token));
      }
      continue;
    }
    const values = groups.value
      .split(",")
      .map(normalize)
      .filter((value) => value !== "");
    if (values.length === 0) {
      continue;
    }
    const clause: QueryClause = {
      key,
      negate: groups.negate === "-",
      op: (groups.op ?? "=") as QueryOp,
      values,
    };
    const error = valueError(clause);
    if (error === null) {
      query.clauses.push(clause);
    } else {
      query.errors.push(error);
    }
  }
  return query;
};

const compare = (left: number, op: QueryOp, right: number): boolean => {
  switch (op) {
    case "<": {
      return left < right;
    }
    case "<=": {
      return left <= right;
    }
    case ">": {
      return left > right;
    }
    case ">=": {
      return left >= right;
    }
    default: {
      return left === right;
    }
  }
};

/** Normalised names a building answers to as a type: its type, family and family's first word. */
const typeNames = (building: RawBuilding): Set<string> => {
  const names = new Set([normalize(building.t)]);
  if (building.g !== null) {
    names.add(normalize(building.g));
    const [first] = splitCamel(building.g).split(" ");
    if (first !== undefined) {
      names.add(normalize(first));
    }
  }
  return names;
};

const matchesType = (building: RawBuilding, value: string): boolean => {
  const names = typeNames(building);
  const wanted = [
    ...(TYPE_ALIASES[value] ?? [value]),
    value.replace(PLURAL, ""),
  ];
  return wanted.some((name) => names.has(name));
};

const matchesAge = (
  building: RawBuilding,
  op: QueryOp,
  value: string
): boolean => {
  if (op === "=") {
    return (
      normalize(building.a).includes(value) ||
      normalize(ageLabel(building.a)).includes(value)
    );
  }
  const order = ageOrder(building.a);
  const target = resolveAge(value);
  return order !== -1 && target !== undefined
    ? compare(order, op, ageOrder(target))
    : false;
};

const matchesSize = (building: RawBuilding, value: string): boolean => {
  const groups = SIZE.exec(value)?.groups;
  const first = Number(groups?.first);
  const second = Number(groups?.second);
  return (
    (building.w === first && building.h === second) ||
    (building.w === second && building.h === first)
  );
};

const matchesIs = (
  building: RawBuilding,
  value: string,
  context: QueryContext
): boolean => {
  switch (value) {
    case "water": {
      return building.wa === 1;
    }
    case "pinned": {
      return (context.pinned ?? 0) > 0;
    }
    case "culture": {
      return building.cu !== undefined;
    }
    default: {
      return false;
    }
  }
};

const matchesValue = (
  building: RawBuilding,
  clause: QueryClause,
  value: string,
  context: QueryContext
): boolean => {
  switch (clause.key) {
    case "level": {
      return (
        building.lv !== null && compare(building.lv, clause.op, Number(value))
      );
    }
    case "type": {
      return matchesType(building, value);
    }
    case "age": {
      return matchesAge(building, clause.op, value);
    }
    case "size": {
      return matchesSize(building, value);
    }
    case "is": {
      return matchesIs(building, value, context);
    }
    default: {
      return false;
    }
  }
};

const matchesWord = (building: RawBuilding, word: QueryWord): boolean => {
  const found =
    displayName(building).toLowerCase().includes(word.text) ||
    building.id.toLowerCase().includes(word.text);
  return found !== word.negate;
};

/** Whether a building passes every clause and word of a query. */
export const matchesQuery = (
  query: ParsedQuery,
  building: RawBuilding,
  context: QueryContext = {}
): boolean =>
  query.clauses.every(
    (clause) =>
      clause.values.some((value) =>
        matchesValue(building, clause, value, context)
      ) !== clause.negate
  ) && query.words.every((word) => matchesWord(building, word));

/** True when the query filters nothing. */
export const isEmptyQuery = (query: ParsedQuery): boolean =>
  query.clauses.length === 0 && query.words.length === 0;
