import { describe, expect, test } from "bun:test";

import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { useDataTable } from "@hoh-tools/ui/hooks/use-data-table";
import type { UseDataTableProps } from "@hoh-tools/ui/hooks/use-data-table";
import {
  getFilterVariant,
  normalizeColumnFilter,
} from "@hoh-tools/ui/lib/data-table-utils";
import { facetCounts } from "@hoh-tools/ui/lib/facet-counts";
import type { SortingState } from "@tanstack/react-table";
import { renderToStaticMarkup } from "react-dom/server";

import { BATTLE_COLUMNS } from "./battle-columns.tsx";
import {
  BATTLE_OPTION_LABELS,
  BATTLE_VALUES,
  battleRows,
  joinedBattles,
} from "./battle-rows.ts";
import type { BattleRow } from "./battle-rows.ts";
import { withFoundOptions } from "./found-options.ts";

type TableProps = UseDataTableProps<BattleRow>;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = 100 * DAY;

const battle = (change: Partial<BattleSummary>): BattleSummary => ({
  at: NOW - DAY / 2,
  detail: "recap",
  enemyHeroes: ["Odysseus"],
  id: "1",
  location: { type: "" },
  mode: "arena",
  opponent: { id: "9", name: "Eve" },
  ownHeroes: ["Hatshepsut"],
  points: 12,
  result: "won",
  server: "un1",
  side: "attack",
  stars: 0,
  ...change,
});
const BATTLES = [
  battle({}),
  battle({
    at: NOW - 3 * DAY,
    id: "2",
    mode: "campaign",
    ownHeroes: ["Hatshepsut", "WilliamTell"],
    points: undefined,
    result: "lost",
  }),
  battle({
    at: NOW - 40 * DAY,
    detail: "replay",
    id: "3",
    mode: "atlantis",
    points: -5,
    result: null,
    server: "un2",
  }),
];

const ROWS = battleRows(BATTLES, NOW);

const ShownIds = ({ initialState }: Pick<TableProps, "initialState">) => {
  const { table } = useDataTable({
    columns: BATTLE_COLUMNS,
    data: ROWS,
    getRowId: ({ battle: { id } }) => id,
    initialState,
  });
  return table
    .getSortedRowModel()
    .rows.map(({ id }) => id)
    .join(" ");
};

/** The ids of the battles the real columns let through, in the order of the table. */
const ids = (
  filters: Readonly<Record<string, unknown>>,
  sorting: SortingState = []
): string[] => {
  // As the table does with what its filters set.
  const columnFilters = Object.entries(filters).map(([id, value]) =>
    normalizeColumnFilter(
      { id, value },
      getFilterVariant(BATTLE_COLUMNS.find((column) => column.id === id)?.meta)
    )
  );
  return renderToStaticMarkup(
    <ShownIds initialState={{ columnFilters, sorting }} />
  )
    .split(" ")
    .filter(Boolean);
};

describe("battle filters", () => {
  test("let everything through when none is set, newest first", () => {
    expect(ids({})).toEqual(["1", "2", "3"]);
  });

  test("go by what a battle was", () => {
    expect(ids({ mode: ["campaign"] })).toEqual(["2"]);
    expect(ids({ mode: ["campaign", "arena"] })).toEqual(["1", "2"]);
    expect(ids({ result: ["won"] })).toEqual(["1"]);
    expect(ids({ result: ["unknown"] })).toEqual(["3"]);
    expect(ids({ detail: ["replay"] })).toEqual(["3"]);
    expect(ids({ server: ["un2"] })).toEqual(["3"]);
  });

  test("go by time", () => {
    expect(ids({ period: ["day"] })).toEqual(["1"]);
    expect(ids({ period: ["week"] })).toEqual(["1", "2"]);
    expect(ids({ period: ["month"] })).toEqual(["1", "2"]);
  });

  test("need every hero that is picked", () => {
    expect(ids({ ownHeroes: ["Hatshepsut"] })).toEqual(["1", "2", "3"]);
    expect(ids({ ownHeroes: ["Hatshepsut", "WilliamTell"] })).toEqual(["2"]);
  });

  test("leave out battles without points once those are set", () => {
    expect(ids({ points: [-10, 20] })).toEqual(["1", "3"]);
    expect(ids({ points: [0, 20] })).toEqual(["1"]);
  });

  test("find players, heroes and kinds by every word", () => {
    expect(ids({ search: "eve hatshepsut" })).toEqual(["1", "2", "3"]);
    expect(ids({ search: "odysseus arena" })).toEqual(["1"]);
    expect(ids({ search: "nobody" })).toEqual([]);
  });
});

describe("battle order", () => {
  test("puts battles without points last, whichever way", () => {
    expect(ids({}, [{ desc: true, id: "points" }])).toEqual(["1", "3", "2"]);
    expect(ids({}, [{ desc: false, id: "points" }])).toEqual(["3", "1", "2"]);
  });

  test("keeps the stages of an Elite Arena match together", () => {
    const stage = (id: string, number: number, at: number): BattleSummary =>
      battle({
        at,
        id,
        location: { stage: number, type: "" },
        mode: "elite-arena",
      });
    const rows = battleRows(
      [
        stage("second", 1, NOW - HOUR),
        stage("first", 0, NOW - HOUR - 1000),
        battle({ id: "older" }),
      ],
      NOW
    );
    expect(rows.map((row) => row.battle.id)).toEqual([
      "first",
      "second",
      "older",
    ]);
    expect([...joinedBattles(rows)]).toEqual(["first"]);
    expect([...joinedBattles(rows.slice(1))]).toEqual([]);
  });
});

test("soldiers and worlds are options as soon as a battle has them", () => {
  const rows = battleRows(
    [battle({ enemyHeroes: ["IberianEra_Player_Jinete", "Odysseus"] })],
    NOW
  );
  const columns = withFoundOptions(
    BATTLE_COLUMNS,
    facetCounts(rows, BATTLE_VALUES),
    BATTLE_OPTION_LABELS
  );
  const labels = (id: string): string[] | undefined =>
    columns
      .find((column) => column.id === id)
      ?.meta?.options?.map(({ label }) => label);
  expect(labels("enemyHeroes")).toEqual(["Jinete", "Odysseus"]);
  expect(labels("server")).toEqual(["un1"]);
});
