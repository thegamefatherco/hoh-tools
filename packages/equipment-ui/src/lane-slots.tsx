import type { Battle, HeroSlot } from "@hoh-tools/battles/data";
import { className as classLabel, heroById } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";

import { Segmented } from "./controls.tsx";
import { Matchup } from "./encounter-tuning.tsx";
import { HeroCombobox } from "./hero-combobox.tsx";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import type { StatPriorities } from "./stat-priorities.ts";
import { StatPriorityEditor } from "./stat-priority-editor.tsx";
import { allowedIn, PRIORITIES } from "./team-model.ts";
import type { SlotPick, TunedMember } from "./team-model.ts";

const ICON_SIZE = 18;

type StatPrioritiesChange = (
  update: (priorities: StatPriorities) => StatPriorities
) => void;

const SlotRow = ({
  battle,
  heroes,
  member,
  onChange,
  onStatPrioritiesChange,
  pick,
  placedElsewhere,
  slot,
  statPriorities,
}: {
  battle: Battle;
  heroes: readonly OwnedHero[];
  member: TunedMember | undefined;
  onChange: (pick: SlotPick | null) => void;
  onStatPrioritiesChange: StatPrioritiesChange;
  pick: SlotPick | undefined;
  placedElsewhere: ReadonlySet<string>;
  slot: HeroSlot;
  statPriorities: StatPriorities;
}) => {
  const options = heroes.filter((hero) => allowedIn(hero.id, battle, slot));
  const picked = options.find((hero) => hero.id === pick?.heroId) ?? null;
  const def = picked === null ? undefined : heroById(picked.id);
  return (
    <li className="border-border flex flex-col gap-1 border-b py-2 last:border-b-0">
      <div className="flex items-center gap-2">
        <span className="flex w-10 shrink-0 items-center gap-0.5">
          {slot.classes.length === 0 ? (
            <span className="text-muted-foreground">Any</span>
          ) : (
            slot.classes.map((classId) => (
              <span key={classId} title={classLabel(classId)}>
                <ClassIcon classId={classId} size={ICON_SIZE} />
                <span className="sr-only">{classLabel(classId)}</span>
              </span>
            ))
          )}
        </span>
        {def !== undefined && (
          <span className="flex shrink-0 items-center gap-0.5">
            <ElementIcon color={def.color} size={ICON_SIZE} />
            <ClassIcon classId={def.class} size={ICON_SIZE} />
          </span>
        )}
        <HeroCombobox
          className="min-w-0 flex-1"
          disabledIds={placedElsewhere}
          disabledNote="In another slot"
          heroes={options}
          label={`Hero for slot ${slot.id + 1}`}
          onChange={(hero) => {
            onChange(
              hero === null
                ? null
                : { heroId: hero.id, priority: pick?.priority ?? 1 }
            );
          }}
          placeholder="Empty: search heroes"
          value={picked}
        />
      </div>
      {pick !== undefined && (
        <div className="flex flex-wrap items-center justify-between gap-2 pl-12">
          <Matchup matchup={member?.matchup ?? null} />
          <span className="flex flex-wrap items-center gap-x-1">
            <span className="text-muted-foreground">Item priority:</span>
            <Segmented
              label="Item priority"
              onChange={(priority) => {
                onChange({ ...pick, priority });
              }}
              options={PRIORITIES.map((priority) => ({
                description: `${priority.label} priority: counts ×${priority.id} when heroes want the same item`,
                id: priority.id,
                label: priority.label,
              }))}
              value={pick.priority}
            />
          </span>
        </div>
      )}
      {picked !== null && (
        <StatPriorityEditor
          hero={picked}
          key={picked.id}
          onChange={onStatPrioritiesChange}
          priorities={statPriorities}
          triggerClassName="ml-12"
        />
      )}
    </li>
  );
};

/** The battle's lanes, each slot with a hero picker limited to the classes it takes. */
export const LaneSlots = ({
  battle,
  heroes,
  members,
  onChange,
  onStatPrioritiesChange,
  picks,
  statPriorities,
}: {
  battle: Battle;
  heroes: readonly OwnedHero[];
  members: readonly TunedMember[];
  onChange: (slotId: number, pick: SlotPick | null) => void;
  onStatPrioritiesChange: StatPrioritiesChange;
  picks: ReadonlyMap<number, SlotPick>;
  statPriorities: StatPriorities;
}) => {
  const twoLanes = battle.lanes.length > 1;
  const memberBySlot = new Map(members.map((entry) => [entry.slotId, entry]));
  return (
    <div className={twoLanes ? "grid gap-3 @lg:grid-cols-2" : "grid"}>
      {battle.lanes.map((lane) => (
        <section
          aria-label={twoLanes ? `Lane ${lane.index + 1}` : "Heroes"}
          className="border-border flex flex-col border px-3 py-1"
          key={lane.index}
        >
          <h2 className="pt-1 text-base font-semibold">
            {twoLanes ? `Lane ${lane.index + 1}` : "Heroes"}
          </h2>
          <ul>
            {lane.slots.map((slot) => {
              const pick = picks.get(slot.id);
              const placedElsewhere = new Set(
                [...picks]
                  .filter(([slotId]) => slotId !== slot.id)
                  .map(([, entry]) => entry.heroId)
              );
              return (
                <SlotRow
                  battle={battle}
                  heroes={heroes}
                  key={slot.id}
                  member={memberBySlot.get(slot.id)}
                  onChange={(next) => {
                    onChange(slot.id, next);
                  }}
                  onStatPrioritiesChange={onStatPrioritiesChange}
                  pick={pick}
                  placedElsewhere={placedElsewhere}
                  slot={slot}
                  statPriorities={statPriorities}
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
};
