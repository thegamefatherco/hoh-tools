import { BUILDING_DATA } from "@hoh-tools/gamedata/buildings";

import type { DueGroup } from "./queue-timers";
import { cultureOf, resolveRule } from "./settings";
import type { AlertSettings } from "./settings";

/** What of the due groups the player wants to hear about. */
export const wantedGroups = (
  due: readonly DueGroup[],
  settings: AlertSettings
): DueGroup[] => {
  const { isPaused, mutedCultures = [] } = settings;
  if (isPaused) {
    return [];
  }
  return due.flatMap((group) => {
    const { isOn, mutedTypes } = resolveRule(settings, group.kind);
    const isMutedCity =
      group.cityId !== undefined &&
      mutedCultures.includes(cultureOf(group.cityId));
    if (!isOn || isMutedCity) {
      return [];
    }
    const items = group.items.filter(({ buildingId }) => {
      const type = BUILDING_DATA.buildings[buildingId ?? ""]?.[1];
      return type === undefined || !mutedTypes.includes(type);
    });
    return items.length === 0 ? [] : [{ ...group, items }];
  });
};
