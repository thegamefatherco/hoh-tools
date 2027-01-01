import {
  className as classLabel,
  heroById,
  rarityName,
} from "@hoh-tools/equipment/data";
import { GUIDE_LIMITS } from "@hoh-tools/equipment/guides";
import type { BuildGuide, RelicPick } from "@hoh-tools/equipment/guides";
import {
  relicById,
  relicCost,
  relicsForClass,
  relicStepLabel,
} from "@hoh-tools/equipment/relics";
import type { RelicDef } from "@hoh-tools/equipment/relics";
import { Button } from "@hoh-tools/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { cn } from "@hoh-tools/ui/lib/utils";
import { X } from "lucide-react";
import { useMemo } from "react";

import { CommentInput, GuideSection } from "./guide-section.tsx";
import { copiesText } from "./guide-text.ts";
import { RelicIcon, ResourceAmount } from "./icons.tsx";
import { rarityClass } from "./item-card.tsx";
import { SearchAdd } from "./search-add.tsx";
import type { AddGroup, AddOption } from "./search-add.tsx";
import type { GuideChange } from "./use-guides.ts";

const OPTION_ICON_SIZE = 28;
const RELIC_ICON_SIZE = 40;

/** What it costs to bring a fresh relic to a step. */
export const RelicCostText = ({
  relic,
  step,
}: {
  relic: RelicDef;
  step: number;
}) => {
  const cost = relicCost(relic, step);
  if (cost.copies === 0 && cost.dust === 0) {
    return <span>No upgrades to pay</span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 tabular-nums">
      {cost.copies > 0 && <span>{copiesText(cost)}</span>}
      {cost.dust > 0 && (
        <ResourceAmount
          amount={cost.dust}
          name="Relic Dust"
          resource="relic_dust"
        />
      )}
    </span>
  );
};

/** The total of a build's relics: what the main one costs. */
export const RelicTotal = ({ relics }: { relics: readonly RelicPick[] }) => {
  const [main, ...alternatives] = relics;
  const relic = main === undefined ? undefined : relicById(main.id);
  return main === undefined || relic === undefined ? null : (
    <span className="text-muted-foreground inline-flex flex-wrap items-center gap-x-1.5">
      Total{alternatives.length > 0 ? " for the main relic" : ""}:
      <RelicCostText relic={relic} step={main.step} />
    </span>
  );
};

/** A relic's icon, name, and whether it is the main one. */
export const RelicHeading = ({
  isMain,
  relic,
}: {
  isMain: boolean;
  relic: RelicDef;
}) => (
  <>
    <RelicIcon relic={relic.id} size={RELIC_ICON_SIZE} />
    <span className="grid min-w-0">
      <span
        className={cn("font-medium", rarityClass(relic.rarity))}
        title={rarityName(relic.rarity)}
      >
        {relic.name}
      </span>
      <span className="text-muted-foreground">
        {isMain ? "Main relic" : "Alternative"}
      </span>
    </span>
  </>
);

const relicGroups = (heroId: string): AddGroup<AddOption>[] => {
  const groups = new Map<number, AddOption[]>();
  for (const relic of relicsForClass(heroById(heroId)?.class ?? "")) {
    const options = groups.get(relic.rarity) ?? [];
    const wearer =
      relic.class === null ? "Any class" : `${classLabel(relic.class)} only`;
    options.push({
      detail: wearer,
      icon: <RelicIcon relic={relic.id} size={OPTION_ICON_SIZE} />,
      key: relic.id,
      label: relic.name,
      searchText: `${relic.name} ${rarityName(relic.rarity)} ${wearer} ${relic.steps[0]?.ability ?? ""}`,
    });
    groups.set(relic.rarity, options);
  }
  return [...groups].map(([rarity, items]) => ({
    items,
    value: rarityName(rarity),
  }));
};

/** The highest level before transcending: a common goal to start from. */
const firstStep = (relic: RelicDef): number =>
  relic.steps.findLastIndex(({ transcendence }) => transcendence === 0);

const RelicEditor = ({
  isMain,
  onChange,
  onMakeMain,
  onRemove,
  pick,
  relic,
}: {
  isMain: boolean;
  onChange: (change: Partial<RelicPick>) => void;
  onMakeMain: () => void;
  onRemove: () => void;
  pick: RelicPick;
  relic: RelicDef;
}) => (
  <li className="border-border flex min-w-0 flex-col gap-2 border p-2">
    <div className="flex items-center gap-2">
      <RelicHeading isMain={isMain} relic={relic} />
      <span className="ml-auto flex items-center gap-1">
        {!isMain && (
          <Button
            aria-label={`Make main: ${relic.name}`}
            onClick={onMakeMain}
            size="sm"
            variant="ghost"
          >
            Make main
          </Button>
        )}
        <Button
          aria-label={`Remove ${relic.name}`}
          onClick={onRemove}
          size="icon-sm"
          title="Remove"
          variant="ghost"
        >
          <X aria-hidden />
        </Button>
      </span>
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <NativeSelect
        aria-label={`Level of ${relic.name}`}
        onChange={(event) => {
          onChange({ step: Number(event.target.value) });
        }}
        size="sm"
        value={pick.step}
      >
        {relic.steps.map((step, index) => (
          <NativeSelectOption key={relicStepLabel(step)} value={index}>
            {relicStepLabel(step)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <RelicCostText relic={relic} step={pick.step} />
    </div>
    <p className="text-muted-foreground">{relic.steps[pick.step]?.ability}</p>
    <CommentInput
      label={`Comment on ${relic.name}`}
      onChange={(note) => {
        onChange({ note });
      }}
      value={pick.note}
    />
  </li>
);

/** The main relic and its alternatives, each with the level to aim for. */
export const RelicsEditor = ({
  guide,
  onChange,
}: {
  guide: BuildGuide;
  onChange: (change: GuideChange) => void;
}) => {
  const { heroId, relics } = guide;
  const groups = useMemo(() => relicGroups(heroId), [heroId]);
  const isFull = relics.length >= GUIDE_LIMITS.relics;
  const update = (change: (relics: RelicPick[]) => RelicPick[]): void => {
    onChange((current) => ({ ...current, relics: change(current.relics) }));
  };
  return (
    <GuideSection meta={<RelicTotal relics={relics} />} title="Relics">
      <SearchAdd
        addedKeys={new Set(relics.map(({ id }) => id))}
        disabled={isFull}
        emptyText="No relic matches."
        groups={groups}
        label="Add a relic"
        onAdd={({ key }) => {
          const relic = relicById(key);
          if (relic !== undefined) {
            update((current) => [
              ...current,
              { id: key, note: "", step: firstStep(relic) },
            ]);
          }
        }}
        placeholder={
          isFull
            ? `No more than ${GUIDE_LIMITS.relics} relics`
            : "Add a relic: search by name or effect"
        }
      />
      <ul className="grid gap-2 @3xl:grid-cols-2">
        {relics.map((pick, index) => {
          const relic = relicById(pick.id);
          return relic === undefined ? null : (
            <RelicEditor
              isMain={index === 0}
              key={pick.id}
              onChange={(change) => {
                update((current) =>
                  current.map((entry) =>
                    entry.id === pick.id ? { ...entry, ...change } : entry
                  )
                );
              }}
              onMakeMain={() => {
                update((current) => [
                  ...current.filter(({ id }) => id === pick.id),
                  ...current.filter(({ id }) => id !== pick.id),
                ]);
              }}
              onRemove={() => {
                update((current) => current.filter(({ id }) => id !== pick.id));
              }}
              pick={pick}
              relic={relic}
            />
          );
        })}
      </ul>
    </GuideSection>
  );
};
