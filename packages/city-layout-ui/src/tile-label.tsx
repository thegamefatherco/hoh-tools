import { ISO_X, ISO_Y } from "@hoh-tools/city-layout/geometry";
import type { Point } from "@hoh-tools/city-layout/geometry";

import type { TileLabelSpec } from "./tile-art";

/** Approximate glyph width relative to the font size. */
const CHAR_WIDTH = 0.62;
/** A text row takes this many font sizes of height. */
const LINE_HEIGHT = 1.1;
/** Share of the label box width and height the label may use (flat view). */
const WIDTH_FIT = 0.85;
const HEIGHT_FIT = 0.8;
/** Share of the diamond the label may reach towards its edges (isometric view). */
const DIAMOND_FIT = 0.85;
/** Code labels: at most this font size, and this share of the tile's short side. */
const MAX_CODE_SIZE = 0.9;
const CODE_SHARE = 0.45;
/** Names may grow larger on big tiles (city hall, barracks). */
const MAX_NAME_SIZE = 1.4;
/** Below this font size a name is unreadable, so the tile shows its code. */
const MIN_NAME_SIZE = 0.4;
const MAX_ICON_LABEL_SIZE = 0.9;
const MAX_NAME_LINES = 3;
/** Icon size and the gap after an inline icon, in font sizes. */
const ICON_EM = 2.2;
const ICON_GAP_EM = 0.25;
const LEVEL_SCALE = 0.85;
const LEVEL_WEIGHT = 500;
const TEXT_WEIGHT = 600;
/** Happiness face (flat view): share of the tile's short side, clamped to these sizes. */
const BADGE_SHARE = 0.3;
const MIN_BADGE = 0.7;
const MAX_BADGE = 1.4;
/** Flat view: badge centre this many badge sizes (plus the inset) in from the corner. */
const BADGE_REACH = 0.8;
const BADGE_INSET = 0.15;
/** Isometric view: share of the diamond's height, clamped to these sizes. */
const ISO_BADGE_SHARE = 0.35;
const MIN_ISO_BADGE = 0.5;
/**
 * Isometric view: badge centre this many badge sizes (plus the inset) in from the right
 * tip, so the square fits the tip's 60° angle (½ + ½·√3 ≈ 1.37).
 */
const ISO_BADGE_REACH = 1.4;
const ISO_BADGE_INSET = 0.1;

interface RowIcon {
  em: number;
  url: string;
}

interface RowText {
  em: number;
  value: string;
  weight: number;
}

/** One line of a label: an icon, a text, or an icon followed by a text. */
interface Row {
  icon?: RowIcon;
  text?: RowText;
}

export interface FittedLabel {
  /** The code this tile shows, for the code key; null when it shows a name or icon. */
  code: { code: string; name: string } | null;
  /** Shift of the label from the tile centre, clear of the happiness face. */
  offset: Point;
  rows: Row[];
  /** Font size in tiles. */
  size: number;
}

/** Where a label may go: the tile minus the happiness face, flat or isometric. */
type Frame =
  | {
      /** Height of the band at the bottom kept for the face. */
      band: number;
      h: number;
      kind: "rect";
      w: number;
    }
  | {
      halfH: number;
      halfW: number;
      kind: "diamond";
      /** How far right of the centre the label may reach (the face's left edge), or null. */
      limit: number | null;
    };

interface Fit {
  offset: Point;
  size: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const rowWidth = ({ icon, text }: Row): number =>
  (icon?.em ?? 0) +
  (icon && text ? ICON_GAP_EM : 0) +
  (text ? text.value.length * CHAR_WIDTH * text.em : 0);

const rowHeight = ({ icon, text }: Row): number =>
  Math.max(icon?.em ?? 0, text ? text.em * LINE_HEIGHT : 0);

/** Half the diagonals of a w×h tile in the isometric view. */
const diamondOf = (w: number, h: number): { halfH: number; halfW: number } => ({
  halfH: ((w + h) * ISO_Y) / 2,
  halfW: ((w + h) * ISO_X) / 2,
});

/** The happiness face size for a tile, in tiles. */
export const badgeSizeOf = (w: number, h: number, iso: boolean): number =>
  iso
    ? clamp(
        diamondOf(w, h).halfH * 2 * ISO_BADGE_SHARE,
        MIN_ISO_BADGE,
        MAX_BADGE
      )
    : clamp(Math.min(w, h) * BADGE_SHARE, MIN_BADGE, MAX_BADGE);

const isoBadgeReach = (size: number): number =>
  size * ISO_BADGE_REACH + ISO_BADGE_INSET;

const frameOf = (
  w: number,
  h: number,
  hasBadge: boolean,
  iso: boolean
): Frame => {
  if (!iso) {
    return {
      band: hasBadge ? badgeSizeOf(w, h, false) : 0,
      h,
      kind: "rect",
      w,
    };
  }
  const { halfH, halfW } = diamondOf(w, h);
  const badge = badgeSizeOf(w, h, true);
  return {
    halfH,
    halfW,
    kind: "diamond",
    limit: hasBadge ? halfW - isoBadgeReach(badge) - badge / 2 : null,
  };
};

/**
 * The largest font size at which content `width`×`height` (per unit of font size) fits.
 * In a diamond, a centred box fits when its half-sizes over the half-diagonals sum to at
 * most 1; when that box would reach the face, it moves left instead.
 */
const fitBox = (
  width: number,
  height: number,
  frame: Frame,
  max: number
): Fit => {
  if (frame.kind === "rect") {
    return {
      offset: [0, -frame.band / 2],
      size: Math.min(
        max,
        (frame.w * WIDTH_FIT) / width,
        ((frame.h - frame.band) * HEIGHT_FIT) / height
      ),
    };
  }
  const { halfH, halfW, limit } = frame;
  const centred = Math.min(
    max,
    DIAMOND_FIT / (width / (2 * halfW) + height / (2 * halfH))
  );
  if (limit === null || (width * centred) / 2 <= limit) {
    return { offset: [0, 0], size: centred };
  }
  // Right edge on the limit: |x| + w/2 = w − limit, so (w − limit)/halfW + h/(2·halfH) ≤ fit.
  const size = Math.min(
    max,
    (DIAMOND_FIT + limit / halfW) / (width / halfW + height / (2 * halfH))
  );
  return { offset: [Math.min(0, limit - (width * size) / 2), 0], size };
};

const fitRows = (rows: Row[], frame: Frame, max: number): Fit =>
  fitBox(
    Math.max(...rows.map(rowWidth)),
    rows.reduce((sum, row) => sum + rowHeight(row), 0),
    frame,
    max
  );

const textRow = (value: string, em = 1, weight = TEXT_WEIGHT): Row => ({
  text: { em, value, weight },
});

const levelRows = (level: number | null): Row[] =>
  level === null ? [] : [textRow(String(level), LEVEL_SCALE, LEVEL_WEIGHT)];

/** The candidate with the largest font. */
const best = (
  candidates: Row[][],
  frame: Frame,
  max: number
): Fit & { rows: Row[] } => {
  let winner = { offset: [0, 0] as Point, rows: candidates[0], size: -1 };
  for (const rows of candidates) {
    const fit = fitRows(rows, frame, max);
    if (fit.size > winner.size) {
      winner = { ...fit, rows };
    }
  }
  return winner;
};

/** Every split of the words into `count` lines that keeps word order. */
const splits = (words: string[], count: number): string[][] => {
  if (count === 1) {
    return [[words.join(" ")]];
  }
  const result: string[][] = [];
  for (let cut = 1; cut <= words.length - count + 1; cut += 1) {
    const head = words.slice(0, cut).join(" ");
    for (const rest of splits(words.slice(cut), count - 1)) {
      result.push([head, ...rest]);
    }
  }
  return result;
};

/** Code and level on one line ("H·3"), or stacked when that gives larger text. */
const codeLabel = (
  code: string,
  level: number | null,
  name: string,
  frame: Frame,
  shortSide: number
): FittedLabel => {
  const candidates =
    level === null
      ? [[textRow(code)]]
      : [[textRow(`${code}·${level}`)], [textRow(code), ...levelRows(level)]];
  return {
    code: { code, name },
    ...best(candidates, frame, Math.min(MAX_CODE_SIZE, shortSide * CODE_SHARE)),
  };
};

/**
 * Lays out a tile's label for a w×h tile; `hasBadge` keeps room for the happiness face,
 * `iso` fits the label inside the isometric diamond.
 */
export const fitTileLabel = (
  spec: TileLabelSpec,
  w: number,
  h: number,
  hasBadge: boolean,
  iso: boolean
): FittedLabel => {
  const frame = frameOf(w, h, hasBadge, iso);
  const shortSide = Math.min(w, h);
  if (spec.kind === "code") {
    return codeLabel(spec.text, spec.level, spec.name, frame, shortSide);
  }
  if (spec.kind === "icon") {
    const icon = { em: ICON_EM, url: spec.icon };
    const level = spec.level === null ? null : String(spec.level);
    const candidates: Row[][] =
      level === null
        ? [[{ icon }]]
        : [
            [{ icon, text: { em: 1, value: level, weight: TEXT_WEIGHT } }],
            [{ icon }, textRow(level)],
          ];
    return { code: null, ...best(candidates, frame, MAX_ICON_LABEL_SIZE) };
  }
  const words = spec.name.split(" ");
  const head: Row[] = spec.icon
    ? [{ icon: { em: ICON_EM, url: spec.icon } }]
    : [];
  const candidates: Row[][] = [];
  for (
    let count = 1;
    count <= Math.min(MAX_NAME_LINES, words.length);
    count += 1
  ) {
    for (const lines of splits(words, count)) {
      candidates.push([
        ...head,
        ...lines.map((line) => textRow(line)),
        ...levelRows(spec.level),
      ]);
    }
  }
  const named = best(candidates, frame, MAX_NAME_SIZE);
  if (named.size >= MIN_NAME_SIZE) {
    return { code: null, ...named };
  }
  return codeLabel(spec.code, spec.level, spec.name, frame, shortSide);
};

const RowView = ({
  center,
  row,
  size,
}: {
  center: Point;
  row: Row;
  size: number;
}) => {
  const [cx, cy] = center;
  const { icon, text } = row;
  const left = cx - (rowWidth(row) * size) / 2;
  const iconSize = (icon?.em ?? 0) * size;
  return (
    <>
      {icon ? (
        <image
          height={iconSize}
          href={icon.url}
          pointerEvents="none"
          preserveAspectRatio="xMidYMid meet"
          width={iconSize}
          x={text ? left : cx - iconSize / 2}
          y={cy - iconSize / 2}
        />
      ) : null}
      {text ? (
        <text
          dominantBaseline="central"
          fontSize={text.em * size}
          fontWeight={text.weight}
          pointerEvents="none"
          textAnchor={icon ? "start" : "middle"}
          x={icon ? left + iconSize + ICON_GAP_EM * size : cx}
          y={cy}
        >
          {text.value}
        </text>
      ) : null}
    </>
  );
};

/** A fitted label on a tile whose centre is `center`. */
export const TileLabel = ({
  center: [tileX, tileY],
  className,
  label: {
    offset: [dx, dy],
    rows,
    size,
  },
}: {
  center: Point;
  className: string;
  label: FittedLabel;
}) => {
  const cx = tileX + dx;
  const cy = tileY + dy;
  const heights = rows.map((row) => rowHeight(row) * size);
  const total = heights.reduce((sum, height) => sum + height, 0);
  /** Centre y of each row: the rows above it plus half its own height. */
  const centers = heights.map(
    (height, index) =>
      cy -
      total / 2 +
      heights.slice(0, index).reduce((sum, above) => sum + above, 0) +
      height / 2
  );
  return (
    <g className={className}>
      {rows.map((row, index) => (
        <RowView
          center={[cx, centers[index]]}
          // oxlint-disable-next-line react/no-array-index-key -- rows of one static label
          key={index}
          row={row}
          size={size}
        />
      ))}
    </g>
  );
};

const unit = ([fromX, fromY]: Point, [toX, toY]: Point): Point => {
  const length = Math.hypot(toX - fromX, toY - fromY) || 1;
  return [(toX - fromX) / length, (toY - fromY) / length];
};

/**
 * The happiness face: inside the tile's bottom-right corner in the flat view, and inside
 * the diamond's right tip in the isometric one (where the diamond has room for it).
 */
export const HappinessBadge = ({
  corners,
  h,
  iso,
  url,
  w,
}: {
  corners: Point[];
  h: number;
  iso: boolean;
  url: string;
  w: number;
}) => {
  const size = badgeSizeOf(w, h, iso);
  const [first, second, third] = corners;
  let center: Point;
  if (iso) {
    // The third corner (max x, max y) is the right tip; the bisector points left.
    center = [third[0] - isoBadgeReach(size), third[1]];
  } else {
    // The second corner (max x, min y) is the bottom-right one on screen.
    const [ax, ay] = unit(second, first);
    const [bx, by] = unit(second, third);
    const [dx, dy] = unit([0, 0], [ax + bx, ay + by]);
    const reach = size * BADGE_REACH + BADGE_INSET;
    center = [second[0] + dx * reach, second[1] + dy * reach];
  }
  return (
    <image
      height={size}
      href={url}
      pointerEvents="none"
      preserveAspectRatio="xMidYMid meet"
      width={size}
      x={center[0] - size / 2}
      y={center[1] - size / 2}
    />
  );
};
