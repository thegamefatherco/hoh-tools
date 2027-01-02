import { HUNT_TIERS, stageById } from "@hoh-tools/battles/data";
import type { HuntTier } from "@hoh-tools/battles/data";
import { colorName, heroName } from "@hoh-tools/equipment/data";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import type { ReactNode } from "react";
import { useDeferredValue, useId, useMemo, useState } from "react";

import { stagePreview } from "./battle-preview.ts";
import { TYPED_REASONS } from "./controls.tsx";
import type { HuntBattle } from "./hunt-model.ts";
import {
  battleName,
  demandText,
  FOLLOW,
  groupStarts,
  summarizeTier,
} from "./hunt-options.ts";
import type { StartGroup, StartOption } from "./hunt-options.ts";
import { ElementIcon } from "./icons.tsx";
import { matchesSearch } from "./team-model.ts";

const COLOR_ICON_SIZE = 14;

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const Badge = ({ children }: { children: ReactNode }) => (
  <span className="bg-primary/15 shrink-0 px-1.5 font-medium">{children}</span>
);

const MutedBadge = ({
  children,
  title,
}: {
  children: ReactNode;
  title?: string;
}) => (
  <span className="bg-muted shrink-0 px-1.5 tabular-nums" title={title}>
    {children}
  </span>
);

const tierText = (tier: HuntTier): string => {
  const { battles, shrines, stages } = summarizeTier(tier);
  return [
    `Power ${tier.recommendedPower.toLocaleString("en-US")}`,
    plural(stages, "stage"),
    plural(battles, "battle"),
    plural(shrines, "shrine"),
  ].join(" · ");
};

const tierName = (tier: HuntTier): string => tier.name;

const tierLabel = (tier: HuntTier): string =>
  `${tier.name} · Exhaustion ${tier.exhaustion}`;

/** Pick a Treasure Hunt tier, with what it asks of the player. */
export const TierPicker = ({
  onChange,
  played,
  value,
}: {
  onChange: (tier: number) => void;
  /** The tier being played, if one is. */
  played: number | null;
  value: HuntTier;
}) => {
  const id = useId();
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search);
  const tiers = useMemo(
    () => HUNT_TIERS.filter((tier) => matchesSearch(tierLabel(tier), query)),
    [query]
  );
  return (
    <Field className="min-w-56 flex-1 @3xl:max-w-80">
      <FieldLabel className="text-muted-foreground" htmlFor={id}>
        Tier
      </FieldLabel>
      <Combobox<HuntTier>
        autoHighlight
        filter={null}
        inputValue={search}
        isItemEqualToValue={(item, selected) => item.tier === selected.tier}
        itemToStringLabel={tierName}
        items={tiers}
        onInputValueChange={(text, details) => {
          if (TYPED_REASONS.has(details.reason)) {
            setSearch(text);
          }
        }}
        onValueChange={(next) => {
          setSearch("");
          if (next !== null) {
            onChange(next.tier);
          }
        }}
        value={value}
      >
        <ComboboxInput
          className="w-full"
          id={id}
          placeholder={tierLabel(value)}
        />
        <ComboboxContent className="min-w-80">
          <ComboboxEmpty>No tier matches.</ComboboxEmpty>
          <ComboboxList>
            {(tier: HuntTier) => (
              <ComboboxItem key={tier.tier} value={tier}>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium">{tier.name}</span>
                    <MutedBadge title="Battles a hero rests for after fighting">
                      Exhaustion {tier.exhaustion}
                    </MutedBadge>
                    {tier.tier === played && <Badge>Playing</Badge>}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {tierText(tier)}
                  </span>
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
};

const battleText = (battle: HuntBattle): string => {
  const stage = stageById(battle.battle.id);
  const preview = stage === undefined ? null : stagePreview(stage);
  const parts: string[] = [];
  if (preview !== null) {
    parts.push(plural(preview.waves, "wave"));
    if (preview.levels !== null) {
      const [low, high] = preview.levels;
      parts.push(low === high ? `Lv ${low}` : `Lv ${low}–${high}`);
    }
  }
  if (battle.enemyHeroes.length > 0) {
    parts.push(`against ${battle.enemyHeroes.map(heroName).join(", ")}`);
  }
  return parts.join(" · ");
};

const BattleOption = ({
  battle,
  current,
}: {
  battle: HuntBattle;
  /** Index of the battle the player is at, or null when this tier isn't being played. */
  current: number | null;
}) => {
  const stage = stageById(battle.battle.id);
  const colors = stage === undefined ? [] : (stagePreview(stage)?.colors ?? []);
  return (
    <ComboboxItem className="items-center" value={battle}>
      <span className="grid min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">{battleName(battle)}</span>
          {battle.index === current && <Badge>You are here</Badge>}
          {current !== null && battle.index < current && (
            <MutedBadge>Done</MutedBadge>
          )}
        </span>
        <span className="text-muted-foreground truncate tabular-nums">
          {battleText(battle)}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-0.5">
        {colors.map((color) => (
          <ElementIcon
            color={color}
            key={color}
            size={COLOR_ICON_SIZE}
            title={colorName(color)}
          />
        ))}
      </span>
      <MutedBadge title="Difficulty: enemy levels and heroes next to this tier's average battle">
        {demandText(battle.demand)}
      </MutedBadge>
    </ComboboxItem>
  );
};

const isSameStart = (item: StartOption, value: StartOption): boolean =>
  item === value ||
  (item !== FOLLOW && value !== FOLLOW && item.index === value.index);

/** Follow the game, or start at a battle of the tier. */
export const StartPicker = ({
  battles,
  current,
  followLabel,
  from,
  onChange,
}: {
  battles: readonly HuntBattle[];
  /** Index of the battle the player is at, or null when this tier isn't being played. */
  current: number | null;
  /** What following the game means for the tier shown. */
  followLabel: string;
  from: number | null;
  onChange: (from: number | null) => void;
}) => {
  const id = useId();
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search);
  const groups = useMemo(
    () => groupStarts(battles, followLabel, query),
    [battles, followLabel, query]
  );
  const picked = from === null ? undefined : battles[from];
  const value: StartOption = picked ?? FOLLOW;
  const labelOf = (option: StartOption): string =>
    option === FOLLOW ? followLabel : battleName(option);
  return (
    <Field className="min-w-56 flex-1 @3xl:max-w-80">
      <FieldLabel className="text-muted-foreground" htmlFor={id}>
        Start at
      </FieldLabel>
      <Combobox<StartOption>
        autoHighlight
        filter={null}
        inputValue={search}
        isItemEqualToValue={isSameStart}
        itemToStringLabel={labelOf}
        items={groups}
        onInputValueChange={(text, details) => {
          if (TYPED_REASONS.has(details.reason)) {
            setSearch(text);
          }
        }}
        onValueChange={(next) => {
          setSearch("");
          if (next !== null) {
            onChange(next === FOLLOW ? null : next.index);
          }
        }}
        value={value}
      >
        <ComboboxInput
          className="w-full"
          id={id}
          placeholder={labelOf(value)}
        />
        <ComboboxContent className="min-w-96">
          <ComboboxEmpty>No battle matches.</ComboboxEmpty>
          <ComboboxList>
            {(group: StartGroup) => (
              <ComboboxGroup items={group.items} key={group.value}>
                {group.value !== "" && (
                  <ComboboxLabel className="bg-popover sticky top-0 z-10 font-medium">
                    {group.value}
                  </ComboboxLabel>
                )}
                <ComboboxCollection>
                  {(option: StartOption) =>
                    option === FOLLOW ? (
                      <ComboboxItem key={FOLLOW} value={FOLLOW}>
                        <span className="truncate font-medium">
                          {followLabel}
                        </span>
                      </ComboboxItem>
                    ) : (
                      <BattleOption
                        battle={option}
                        current={current}
                        key={option.index}
                      />
                    )
                  }
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
};
