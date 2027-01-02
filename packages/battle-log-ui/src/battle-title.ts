import { modeLabel, placeLabel } from "@hoh-tools/battle-log/modes";
import type {
  BattleDetail,
  BattleStyle,
  BattleSummary,
} from "@hoh-tools/battle-log/record";

/** "Treasure Hunt · Grandmaster I · Stage 1 · 20", "Arena · Ann". */
export const battleTitle = ({
  location,
  mode,
  opponent,
}: BattleSummary): string =>
  [modeLabel(mode), placeLabel(location), opponent?.name]
    .filter((part) => part !== undefined && part !== null && part !== "")
    .join(" · ");

export const DETAIL_LABELS: Readonly<Record<BattleDetail, string>> = {
  lineup: "Line-up only",
  none: "Listed only",
  recap: "Recap",
  replay: "Replay",
};

export const STYLE_LABELS: Readonly<Record<BattleStyle, string>> = {
  auto: "Auto",
  played: "Played",
  resolved: "Resolved",
};
