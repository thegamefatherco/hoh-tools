import type { FactorId } from "@hoh-tools/battles/tuning";
import { currentBuild } from "@hoh-tools/equipment/builds";
import {
  className as classLabel,
  heroById,
  heroName,
  statName,
} from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { StatMode } from "@hoh-tools/equipment/stats";
import type { MemberPlan, TeamPlan } from "@hoh-tools/equipment/team";

import { SetBadges, SlotCards } from "./build-cards.tsx";
import { EncounterTuning } from "./encounter-tuning.tsx";
import { EquipButton } from "./equip-controls.tsx";
import type { Equipping } from "./equip-controls.tsx";
import { planEquip } from "./equip-plan.ts";
import { formatFit, formatGain } from "./format.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import {
  DEFAULT_STAT_LEVEL,
  NO_STAT_LEVELS,
  STAT_LEVELS,
  recommendedStats,
  statLevel,
} from "./stat-priorities.ts";
import type { StatLevels, StatPriorities } from "./stat-priorities.ts";
import type { TunedMember } from "./team-model.ts";

const ICON_SIZE = 18;

/** "Attack Top, Heal Taken Ignore"; empty when the hero follows the game's recommendation. */
const changedLevels = (member: TunedMember, levels: StatLevels): string =>
  recommendedStats(member.hero)
    .map(({ stat }) => ({ level: statLevel(levels, stat), stat }))
    .filter(({ level }) => level !== DEFAULT_STAT_LEVEL)
    .map(
      ({ level, stat }) =>
        `${statName(stat)} ${STAT_LEVELS.find((entry) => entry.id === level)?.label ?? ""}`
    )
    .join(", ");

const MemberResult = ({
  disabled,
  equipping,
  items,
  levels,
  member,
  mode,
  plan,
  twoLanes,
}: {
  disabled: ReadonlySet<FactorId>;
  equipping: Equipping | null;
  items: readonly OwnedItem[];
  levels: StatLevels;
  member: TunedMember;
  mode: StatMode;
  plan: MemberPlan;
  twoLanes: boolean;
}) => {
  const def = heroById(plan.heroId);
  const { build } = plan;
  const priorities = changedLevels(member, levels);
  return (
    <section
      aria-label={heroName(plan.heroId)}
      className="border-border flex flex-col gap-2 border p-3"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex items-center gap-1.5">
          <ElementIcon color={def?.color ?? ""} size={ICON_SIZE} />
          <ClassIcon
            classId={def?.class ?? ""}
            size={ICON_SIZE}
            title={classLabel(def?.class ?? "")}
          />
          <h3 className="text-sm font-medium">{heroName(plan.heroId)}</h3>
        </span>
        {twoLanes && (
          <span className="text-muted-foreground">Lane {member.lane + 1}</span>
        )}
        <span
          className="tabular-nums"
          title="Score over the best possible build, with this hero's stat priorities and the encounter tuning"
        >
          Fit {formatFit(build.fit)}
        </span>
        {build.gain > 0 && (
          <span
            className="text-positive tabular-nums"
            title="Over what the hero wears now, with this hero's stat priorities and the encounter tuning"
          >
            {formatGain(build.gain, build.gainRatio)}
          </span>
        )}
        <SetBadges sets={build.sets} />
        {equipping !== null && (
          <span className="ml-auto">
            <EquipButton
              {...equipping}
              label="Equip"
              plan={planEquip(
                [{ heroId: plan.heroId, items: build.items }],
                items
              )}
              title={`Equip ${heroName(plan.heroId)}?`}
            />
          </span>
        )}
      </header>
      {priorities !== "" && (
        <p className="text-muted-foreground">
          Your stat priorities: {priorities}
        </p>
      )}
      <SlotCards
        current={currentBuild(plan.heroId, items)}
        heroId={plan.heroId}
        items={build.items}
        mode={mode}
      />
      <EncounterTuning
        disabled={disabled}
        factors={member.factors}
        weights={member.member.weights}
      />
    </section>
  );
};

/** The plan: each hero's build, what changes from now, and how the encounter tuned it. */
export const TeamResults = ({
  disabled,
  equipping,
  items,
  members,
  mode,
  plan,
  statPriorities,
  twoLanes,
}: {
  disabled: ReadonlySet<FactorId>;
  equipping: Equipping | null;
  items: readonly OwnedItem[];
  members: readonly TunedMember[];
  mode: StatMode;
  plan: TeamPlan;
  statPriorities: StatPriorities;
  twoLanes: boolean;
}) => {
  const memberById = new Map(members.map((entry) => [entry.hero.id, entry]));
  const totalWeight = members.reduce(
    (sum, entry) => sum + entry.member.priority,
    0
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">Best gear</h2>
        <span className="font-medium tabular-nums">
          Team fit {formatFit(totalWeight > 0 ? plan.total / totalWeight : 0)}
        </span>
        <span className="text-muted-foreground">
          Weighted by item priority; no item is used twice.
        </span>
        {!plan.exact && (
          <span className="text-warning">
            Search capped: this plan is very good but not proven best.
          </span>
        )}
        {equipping !== null && (
          <span className="ml-auto">
            <EquipButton
              {...equipping}
              label="Equip whole team"
              plan={planEquip(
                plan.members.map(({ build, heroId }) => ({
                  heroId,
                  items: build.items,
                })),
                items
              )}
              title="Equip the whole team?"
            />
          </span>
        )}
      </div>
      {plan.members.map((entry) => {
        const member = memberById.get(entry.heroId);
        return member === undefined ? null : (
          <MemberResult
            disabled={disabled}
            equipping={equipping}
            items={items}
            key={entry.heroId}
            levels={statPriorities[entry.heroId] ?? NO_STAT_LEVELS}
            member={member}
            mode={mode}
            plan={entry}
            twoLanes={twoLanes}
          />
        );
      })}
    </div>
  );
};
