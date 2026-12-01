import { baseName, buildingById } from "@hoh-tools/city-layout/data";
import type { RawCity, RawExpansion } from "@hoh-tools/city-layout/data";
import {
  cityGeometry,
  expansionNumber,
  unlockedSet,
} from "@hoh-tools/city-layout/geometry";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import { useMemo, useRef, useState } from "react";
import type { Dispatch, PointerEvent } from "react";

import { PanelSection } from "./panel-section";
import { setExpansion, setUnlocked } from "./state";
import type { Action } from "./state";

const HATCH_ID = "city-expansion-blocker";

const describe = (
  city: RawCity,
  expansion: RawExpansion,
  isStart: boolean,
  isUnlocked: boolean
): string => {
  let status = isUnlocked ? "Unlocked" : "Locked";
  if (isStart) {
    status = "Starting expansion (always unlocked)";
  }
  const parts = [
    `Expansion ${expansionNumber(expansion)} · ${city.size}×${city.size} tiles`,
    status,
  ];
  if (expansion.t === "B") {
    parts.push("blocker");
  }
  if (expansion.w) {
    parts.push("water");
  }
  const fixed = expansion.r ? buildingById(expansion.r[0]) : undefined;
  if (fixed) {
    parts.push(`places ${baseName(fixed)}`);
  }
  return parts.join(" · ");
};

const fillOf = (
  expansion: RawExpansion,
  isStart: boolean,
  isUnlocked: boolean
): string => {
  if (isStart) {
    return "var(--city-start)";
  }
  if (!isUnlocked) {
    return "var(--city-locked)";
  }
  return expansion.w ? "var(--city-water)" : "var(--city-land)";
};

/**
 * The expansions picker: every expansion of the city in the display orientation (first
 * expansion at the top-right). Click or drag to toggle; starting expansions stay unlocked.
 */
export const ExpansionsPanel = ({
  city,
  dispatch,
  onNotice,
  setup,
}: {
  city: RawCity;
  dispatch: Dispatch<Action>;
  onNotice: (message: string) => void;
  setup: CitySetup;
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [paint, setPaint] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState<RawExpansion | null>(null);
  const geometry = useMemo(() => cityGeometry(city), [city]);
  const starting = useMemo(() => new Set(city.init), [city]);
  const unlocked = useMemo(
    () => unlockedSet(city, setup.unlocked),
    [city, setup.unlocked]
  );
  const { W, H, x0, y0 } = geometry;
  const { size } = city;

  const expansionAt = (
    event: PointerEvent<SVGSVGElement>
  ): RawExpansion | null => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM()?.inverse();
    if (!svg || !matrix) {
      return null;
    }
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix
    );
    const gameX = point.x + x0;
    const gameY = H - point.y + y0;
    return (
      city.exp.find(
        (expansion) =>
          gameX >= expansion.x &&
          gameX < expansion.x + size &&
          gameY >= expansion.y &&
          gameY < expansion.y + size
      ) ?? null
    );
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>): void => {
    const expansion = expansionAt(event);
    if (!expansion) {
      return;
    }
    if (starting.has(expansion.n)) {
      onNotice("Starting expansions are always unlocked.");
      return;
    }
    const next = !unlocked.has(expansion.n);
    setPaint(next);
    dispatch({ type: "update-city", update: setExpansion(expansion.n, next) });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    const expansion = expansionAt(event);
    setHovered(expansion);
    if (
      paint !== null &&
      expansion &&
      !starting.has(expansion.n) &&
      unlocked.has(expansion.n) !== paint
    ) {
      dispatch({
        type: "update-city",
        update: setExpansion(expansion.n, paint),
      });
    }
  };

  const endPaint = (): void => {
    setPaint(null);
  };

  const tiles = unlocked.size * size * size;
  const gridLines = useMemo(() => {
    const segments: string[] = [];
    for (const expansion of city.exp) {
      const left = expansion.x - x0;
      const top = H - (expansion.y - y0) - size;
      for (let step = 1; step < size; step += 1) {
        segments.push(
          `M${left + step} ${top}v${size}`,
          `M${left} ${top + step}h${size}`
        );
      }
    }
    return segments.join("");
  }, [city, H, size, x0, y0]);

  return (
    <PanelSection
      meta={`${unlocked.size} / ${city.exp.length} · ${tiles} tiles`}
      title="Expansions"
    >
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => {
            dispatch({ type: "update-city", update: setUnlocked([]) });
          }}
          size="sm"
          variant="outline"
        >
          Starting only
        </Button>
        <Button
          onClick={() => {
            dispatch({
              type: "update-city",
              update: setUnlocked(
                city.exp
                  .filter((expansion) => expansion.t !== "B")
                  .map((expansion) => expansion.n)
              ),
            });
          }}
          size="sm"
          variant="outline"
        >
          All (no blockers)
        </Button>
      </div>
      <svg
        aria-label="Expansions map: click or drag over expansions to unlock or lock them"
        className="h-auto w-full cursor-pointer touch-none select-none"
        onPointerCancel={endPaint}
        onPointerDown={onPointerDown}
        onPointerLeave={() => {
          setHovered(null);
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endPaint}
        ref={svgRef}
        role="img"
        viewBox={`0 0 ${W} ${H}`}
      >
        <defs>
          <pattern
            height={0.6}
            id={HATCH_ID}
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
            width={0.6}
          >
            <line
              stroke="currentColor"
              strokeOpacity={0.45}
              strokeWidth={0.15}
              x1={0}
              x2={0}
              y1={0}
              y2={0.6}
            />
          </pattern>
        </defs>
        {city.exp.map((expansion) => {
          const isStart = starting.has(expansion.n);
          const isUnlocked = unlocked.has(expansion.n);
          const x = expansion.x - x0;
          const y = H - (expansion.y - y0) - size;
          return (
            <g key={expansion.n}>
              <rect
                fill={fillOf(expansion, isStart, isUnlocked)}
                fillOpacity={isUnlocked ? 1 : 0.55}
                height={size}
                width={size}
                x={x}
                y={y}
              />
              {expansion.t === "B" ? (
                <rect
                  className="text-foreground"
                  fill={`url(#${HATCH_ID})`}
                  height={size}
                  width={size}
                  x={x}
                  y={y}
                />
              ) : null}
            </g>
          );
        })}
        <path
          className="stroke-foreground"
          d={gridLines}
          strokeOpacity={0.1}
          strokeWidth={0.04}
        />
        {city.exp.map((expansion) => (
          <rect
            className="stroke-foreground"
            fill="none"
            height={size - 0.06}
            key={expansion.n}
            strokeOpacity={0.35}
            strokeWidth={0.06}
            width={size - 0.06}
            x={expansion.x - x0 + 0.03}
            y={H - (expansion.y - y0) - size + 0.03}
          />
        ))}
        {city.areas.map(([x, y, w, h], index) => (
          <rect
            fill="var(--city-culture)"
            fillOpacity={0.25}
            height={h}
            // oxlint-disable-next-line react/no-array-index-key -- areas have no id and never reorder
            key={index}
            width={w}
            x={x - x0}
            y={H - (y - y0) - h}
          />
        ))}
        {city.exp.map((expansion) => {
          const fixed = expansion.r ? buildingById(expansion.r[0]) : undefined;
          if (!expansion.r || !fixed) {
            return null;
          }
          return (
            <rect
              className="stroke-foreground"
              fill="none"
              height={fixed.h - 0.2}
              key={`fixed-${expansion.n}`}
              strokeOpacity={unlocked.has(expansion.n) ? 0.9 : 0.5}
              strokeWidth={0.15}
              width={fixed.w - 0.2}
              x={expansion.r[1] - x0 + 0.1}
              y={H - (expansion.r[2] - y0) - fixed.h + 0.1}
            />
          );
        })}
        {hovered ? (
          <rect
            fill="none"
            height={size - 0.2}
            stroke="var(--city-highlight)"
            strokeWidth={0.2}
            width={size - 0.2}
            x={hovered.x - x0 + 0.1}
            y={H - (hovered.y - y0) - size + 0.1}
          />
        ) : null}
      </svg>
      <p aria-live="polite" className="min-h-4 text-xs">
        {hovered
          ? describe(
              city,
              hovered,
              starting.has(hovered.n),
              unlocked.has(hovered.n)
            )
          : null}
      </p>
      <p className="text-muted-foreground text-xs/relaxed">
        Each square is one expansion of{" "}
        <strong className="text-foreground">
          {size}×{size}
        </strong>{" "}
        tiles; the first expansion is at the top-right. The{" "}
        <strong className="text-foreground">{city.init.length}</strong> starting
        expansions (sandy) are always unlocked. Click or drag over the others to
        toggle them. Hatched = blocker plot, blue = water, pink = city culture
        area, outline = fixed building placed with that expansion.
      </p>
    </PanelSection>
  );
};
