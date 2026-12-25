import { projectRect } from "@hoh-tools/city-layout/geometry";
import type { Point } from "@hoh-tools/city-layout/geometry";
import type { EngineInput, Layout } from "@hoh-tools/city-layout/input";
import { itemDims } from "@hoh-tools/city-layout/scoring";

import { itemFill } from "./colors";
import type { DragState } from "./use-layout-editor";

const GHOST_OPACITY = 0.75;

const pointsOf = (corners: Point[]): string =>
  corners.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");

/** Edit mode marks: the selected building's outline and the drag ghost with its reach. */
export const EditOverlay = ({
  drag,
  input,
  iso,
  layout,
  selected,
}: {
  drag: DragState | null;
  input: EngineInput;
  iso: boolean;
  layout: Layout;
  selected: number;
}) => {
  const quad = (x: number, y: number, w: number, h: number): Point[] =>
    projectRect(x, y, w, h, input.H, 1, iso);
  const showGhost =
    drag !== null && (drag.moved || drag.carry) && !drag.overTray;
  const ghostItem = drag ? input.items[drag.index] : null;
  const ghostDims = drag && ghostItem ? itemDims(ghostItem, drag.rot) : null;
  const isSelectedShown =
    selected >= 0 && layout.placed[selected] && drag?.index !== selected;
  return (
    <g pointerEvents="none">
      {isSelectedShown ? (
        <polygon
          fill="none"
          points={pointsOf(
            quad(
              layout.px[selected],
              layout.py[selected],
              ...itemDims(input.items[selected], layout.rot[selected])
            )
          )}
          stroke="var(--city-highlight)"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      {showGhost && ghostItem && ghostDims ? (
        <>
          {ghostItem.culture ? (
            <polygon
              fill="none"
              points={pointsOf(
                quad(
                  drag.x - ghostItem.culture[0],
                  drag.y - ghostItem.culture[0],
                  ghostDims[0] + 2 * ghostItem.culture[0],
                  ghostDims[1] + 2 * ghostItem.culture[0]
                )
              )}
              stroke="var(--city-culture)"
              strokeDasharray="5 4"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <polygon
            fill={itemFill(ghostItem)}
            fillOpacity={GHOST_OPACITY}
            points={pointsOf(quad(drag.x, drag.y, ...ghostDims))}
            stroke={drag.valid ? "var(--city-highlight)" : "var(--destructive)"}
            strokeDasharray={drag.valid ? undefined : "4 3"}
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
          />
        </>
      ) : null}
    </g>
  );
};
