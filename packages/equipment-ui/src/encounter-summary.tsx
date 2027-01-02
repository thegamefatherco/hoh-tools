import type { Battle, BattleBoost } from "@hoh-tools/battles/data";
import {
  className as classLabel,
  colorName,
  heroName,
  statName,
  unitTypeName,
} from "@hoh-tools/equipment/data";
import { Button } from "@hoh-tools/ui/components/button";
import { Sparkles } from "lucide-react";

import { OBJECTIVES, summarizeWaves } from "./battle-preview.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";

const ICON_SIZE = 16;
const PERCENT = 100;

const boostText = (boost: BattleBoost): string => {
  const value =
    boost.calc === "mul"
      ? `${Math.round(boost.value * PERCENT)}%`
      : Number(boost.value.toFixed(2)).toString();
  const sign = boost.value < 0 ? "" : "+";
  return `${statName(boost.stat, boost.calc)} ${sign}${value}`;
};

const boostsByHero = (battle: Battle): [string, string[]][] => {
  const byHero = new Map<string, string[]>();
  for (const boost of battle.boosts) {
    const who =
      boost.hero === ""
        ? "Everyone"
        : `${heroName(boost.hero)}${boost.rarity > 0 ? ` (rarity ${boost.rarity})` : ""}`;
    const list = byHero.get(who) ?? [];
    list.push(boostText(boost));
    byHero.set(who, list);
  }
  return [...byHero];
};

const LaneWaves = ({
  battle,
  lane,
  title,
}: {
  battle: Battle;
  lane: number;
  title: string | null;
}) => {
  const waves = summarizeWaves(battle, lane);
  const weaknesses = battle.weaknesses.filter(
    (weakness) => weakness.lane === lane
  );
  const previews = battle.previews.filter((preview) => preview.lane === lane);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {title !== null && <h3 className="text-sm font-medium">{title}</h3>}
      <ol className="flex flex-col gap-0.5">
        {waves.map((wave, index) => (
          // Waves have no id; their position is what the game shows.
          // oxlint-disable-next-line react/no-array-index-key
          <li className="flex flex-wrap items-center gap-x-2" key={index}>
            <span className="text-muted-foreground w-14 shrink-0">
              Wave {index + 1}
            </span>
            {wave.squads === 0 ? (
              <span className="text-muted-foreground">
                Spawned during the battle
                {previews.length > 0 && ":"}
              </span>
            ) : (
              <span className="tabular-nums">
                {wave.squads} squads · Lv {wave.levels[0]}
                {wave.levels[1] === wave.levels[0] ? "" : `–${wave.levels[1]}`}
              </span>
            )}
            {(wave.squads === 0
              ? [...new Set(previews.map((preview) => preview.color))].map(
                  (color): [string, number] => [color, 0]
                )
              : wave.colors
            ).map(([color, count]) => (
              <span
                className="inline-flex items-center gap-0.5 tabular-nums"
                key={color}
                title={colorName(color)}
              >
                <ElementIcon color={color} size={ICON_SIZE} />
                {count > 0 && count}
              </span>
            ))}
            {wave.heroes.length > 0 && (
              <span className="text-muted-foreground truncate">
                {wave.heroes.join(", ")}
              </span>
            )}
          </li>
        ))}
      </ol>
      {weaknesses.length > 0 && (
        <p>
          Weak to{" "}
          {weaknesses
            .map(
              (weakness) =>
                `${weakness.status} (+${Math.round(weakness.percent * PERCENT)}%)`
            )
            .join(", ")}
        </p>
      )}
    </div>
  );
};

/** What the battle throws at the team, and what it rewards. */
export const EncounterSummary = ({
  battle,
  suggesting = null,
}: {
  battle: Battle;
  /** Placing the game's suggested heroes, where there is a team to put them in. */
  suggesting?: { canSuggest: boolean; onUse: () => void } | null;
}) => {
  const boosts = boostsByHero(battle);
  const twoLanes = battle.lanes.length > 1;
  return (
    <section
      aria-label="Encounter"
      className="border-border flex flex-col gap-2 border p-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{OBJECTIVES[battle.objective]}</span>
        <span className="text-muted-foreground tabular-nums">
          {battle.waves.length} {battle.waves.length === 1 ? "wave" : "waves"} ·{" "}
          {battle.maxDuration}s
        </span>
        {battle.boss && (
          <span className="bg-destructive/15 text-destructive px-1.5 font-medium">
            Boss
          </span>
        )}
        {battle.requiredClasses.length > 0 && (
          <span className="flex items-center gap-1">
            <span className="text-muted-foreground">Only classes:</span>
            {battle.requiredClasses.map((classId) => (
              <span
                className="inline-flex items-center gap-0.5"
                key={classId}
                title={classLabel(classId)}
              >
                <ClassIcon classId={classId} size={ICON_SIZE} />
                <span className="sr-only">{classLabel(classId)}</span>
              </span>
            ))}
          </span>
        )}
        {battle.requiredColors.length > 0 && (
          <span className="flex items-center gap-1">
            <span className="text-muted-foreground">Only colours:</span>
            {battle.requiredColors.map((color) => (
              <span className="inline-flex items-center gap-0.5" key={color}>
                <ElementIcon color={color} size={ICON_SIZE} />
                {colorName(color)}
              </span>
            ))}
          </span>
        )}
        {battle.requiredTypes.length > 0 && (
          <span>
            <span className="text-muted-foreground">Only types:</span>{" "}
            {battle.requiredTypes.map(unitTypeName).join(", ")}
          </span>
        )}
      </div>
      <div className={twoLanes ? "grid gap-3 @lg:grid-cols-2" : "grid"}>
        {battle.lanes.map((lane) => (
          <LaneWaves
            battle={battle}
            key={lane.index}
            lane={lane.index}
            title={twoLanes ? `Lane ${lane.index + 1}` : null}
          />
        ))}
      </div>
      {boosts.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <span className="text-muted-foreground">Battle boosts</span>
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
            {boosts.map(([who, texts]) => (
              <li key={who}>
                <span className="font-medium">{who}</span>: {texts.join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}
      {suggesting !== null && battle.suggested.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Suggested:</span>
          <span>{battle.suggested.map(heroName).join(", ")}</span>
          <Button
            disabled={!suggesting.canSuggest}
            onClick={() => {
              suggesting.onUse();
            }}
            size="sm"
            title="Put the suggested heroes you own into free slots"
            variant="outline"
          >
            <Sparkles aria-hidden data-icon="inline-start" />
            Use suggested
          </Button>
          {!suggesting.canSuggest && (
            <span className="text-muted-foreground">
              You own none of them, or no slot is free.
            </span>
          )}
        </div>
      )}
    </section>
  );
};
