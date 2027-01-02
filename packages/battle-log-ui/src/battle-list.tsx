import type { BattleGroup } from "@hoh-tools/battle-log/log-stats";
import { BATTLE_MODES } from "@hoh-tools/battle-log/modes";
import type { BattleModeId } from "@hoh-tools/battle-log/modes";
import { unitName } from "@hoh-tools/battle-log/names";
import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { timeAgo } from "@hoh-tools/equipment-ui/format";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";
import { Input } from "@hoh-tools/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { VirtualList } from "@hoh-tools/ui/components/virtual-list";
import { Pin } from "lucide-react";

import { battleTitle, DETAIL_LABELS, STYLE_LABELS } from "./battle-title.ts";
import type { BattleFilters } from "./filters.ts";
import { ResultLabel } from "./result-label.tsx";

const ROW_HEIGHT = 58;
const ALL = "";
const DAYS = [
  { days: 1, label: "Last day" },
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" },
] as const;

const when = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  hourCycle: "h23",
  timeStyle: "short",
});

/** One row of filters above everything they apply to. */
export const BattleFilterBar = ({
  filters,
  onChange,
  servers,
}: {
  filters: BattleFilters;
  onChange: (change: Partial<BattleFilters>) => void;
  servers: readonly string[];
}) => (
  <div aria-label="Filters" className="flex flex-wrap gap-2" role="group">
    <Input
      aria-label="Search players, heroes and places"
      className="h-7 min-w-40 flex-1"
      onChange={({ target }) => {
        onChange({ search: target.value });
      }}
      placeholder="Search players, heroes, places"
      type="search"
      value={filters.search}
    />
    <NativeSelect
      aria-label="Kind of battle"
      onChange={({ target: { value } }) => {
        onChange({ mode: value === ALL ? null : (value as BattleModeId) });
      }}
      size="sm"
      value={filters.mode ?? ALL}
    >
      <NativeSelectOption value={ALL}>All battles</NativeSelectOption>
      {BATTLE_MODES.map(({ id, label }) => (
        <NativeSelectOption key={id} value={id}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
    <NativeSelect
      aria-label="Result"
      onChange={({ target: { value } }) => {
        onChange({
          result: value === "won" || value === "lost" ? value : null,
        });
      }}
      size="sm"
      value={filters.result ?? ALL}
    >
      <NativeSelectOption value={ALL}>Won and lost</NativeSelectOption>
      <NativeSelectOption value="won">Won</NativeSelectOption>
      <NativeSelectOption value="lost">Lost</NativeSelectOption>
    </NativeSelect>
    <NativeSelect
      aria-label="How much is known"
      onChange={({ target: { value } }) => {
        onChange({ detail: value === "replay" ? value : null });
      }}
      size="sm"
      value={filters.detail ?? ALL}
    >
      <NativeSelectOption value={ALL}>Any detail</NativeSelectOption>
      <NativeSelectOption value="replay">With a replay</NativeSelectOption>
    </NativeSelect>
    <NativeSelect
      aria-label="Time"
      onChange={({ target: { value } }) => {
        onChange({ days: value === ALL ? null : Number(value) });
      }}
      size="sm"
      value={filters.days ?? ALL}
    >
      <NativeSelectOption value={ALL}>Any time</NativeSelectOption>
      {DAYS.map(({ days, label }) => (
        <NativeSelectOption key={days} value={days}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
    {servers.length > 1 && (
      <NativeSelect
        aria-label="World"
        onChange={({ target: { value } }) => {
          onChange({ server: value === ALL ? null : value });
        }}
        size="sm"
        value={filters.server ?? ALL}
      >
        <NativeSelectOption value={ALL}>All worlds</NativeSelectOption>
        {servers.map((server) => (
          <NativeSelectOption key={server} value={server}>
            {server}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    )}
  </div>
);

const heroNames = (heroes: readonly string[]): string =>
  heroes.map(unitName).join(", ");

const isWithoutReplay = ({ detail, mode }: BattleSummary): boolean =>
  mode === "atlantis" && detail !== "replay";

const BattleRow = ({
  battle,
  onOpen,
}: {
  battle: BattleSummary;
  onOpen: (battle: BattleSummary) => void;
}) => {
  const { ally, at, detail, isPinned, ownHeroes, points, result, side, style } =
    battle;
  const facts = [
    ...(side === "defense" ? ["Defense"] : []),
    ...(ally === undefined ? [] : [`By ${ally.name || "an ally"}`]),
    ...(style === undefined ? [] : [STYLE_LABELS[style]]),
    isWithoutReplay(battle)
      ? "Open its replay in the game to save it"
      : DETAIL_LABELS[detail],
    ...(points === undefined
      ? []
      : [`${points > 0 ? "+" : ""}${points} points`]),
  ];
  return (
    <button
      className="hover:bg-muted focus-visible:ring-ring/50 grid w-full cursor-pointer grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
      onClick={() => {
        onOpen(battle);
      }}
      type="button"
    >
      <ResultLabel className="row-span-2" result={result} />
      <span className="font-medium">{battleTitle(battle)}</span>
      <span
        className="text-muted-foreground flex items-center gap-1"
        title={when.format(at)}
      >
        {isPinned === true && <Pin aria-label="Pinned" className="size-3" />}
        {timeAgo(at)}
      </span>
      <span className="text-muted-foreground col-span-2 truncate">
        {[...facts, heroNames(ownHeroes)].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
};

const groupKey = ({ key }: BattleGroup): string => key;

/** The battles, newest first. The stages of an Elite Arena match stand together. */
export const BattleList = ({
  groups,
  hasBattles,
  onOpen,
}: {
  groups: readonly BattleGroup[];
  /** Whether there are any without the filters. */
  hasBattles: boolean;
  onOpen: (battle: BattleSummary) => void;
}) =>
  groups.length === 0 ? (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          {hasBattles ? "No battle matches" : "No battles yet"}
        </EmptyTitle>
        <EmptyDescription>
          {hasBattles
            ? "Change or clear the filters above."
            : "Battles you fight in this browser show up here. Open the battle history of an arena or the battle log of Atlantis in the game to add those."}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : (
    <VirtualList
      aria-label="Battles"
      className="border-border border"
      estimateRowHeight={ROW_HEIGHT}
      getKey={groupKey}
      itemClassName="border-border border-b last:border-b-0"
      items={groups}
      renderItem={({ battles }) =>
        battles.map((battle) => (
          <BattleRow battle={battle} key={battle.id} onOpen={onOpen} />
        ))
      }
    />
  );
