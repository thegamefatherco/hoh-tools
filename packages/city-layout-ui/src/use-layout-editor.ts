import {
  canPlaceAt,
  moveItem,
  occupancyOf,
  placeFirstFit,
  rotateItem,
  stashItem,
} from "@hoh-tools/city-layout/edit";
import { unprojectPoint } from "@hoh-tools/city-layout/geometry";
import type { Point } from "@hoh-tools/city-layout/geometry";
import { toStoredResult } from "@hoh-tools/city-layout/input";
import type { EngineInput, Layout } from "@hoh-tools/city-layout/input";
import { itemDims } from "@hoh-tools/city-layout/scoring";
import type { CitySetup, Pin } from "@hoh-tools/city-layout/setup";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type {
  Dispatch,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";

import { commitEdit } from "./state";
import type { Action, PinChange } from "./state";
import { nameOf } from "./use-city-layout";

const UNDO_LIMIT = 50;
const NUDGE_FAR = 5;
const NONE = -1;

/** A building being dragged (or carried after a click in the inventory). */
export interface DragState {
  /** The building follows the pointer until the next click (started by a click). */
  carry: boolean;
  index: number;
  /** The pointer has moved the building off its spot. */
  moved: boolean;
  /** The pointer is over the inventory tray: dropping stashes. */
  overTray: boolean;
  rot: number;
  source: "inventory" | "map";
  /** The candidate spot is free. */
  valid: boolean;
  /** Candidate origin, local tiles. */
  x: number;
  y: number;
}

export interface LayoutEditor {
  beginDrag: (index: number, event: ReactPointerEvent) => void;
  /** Picks a building up from the inventory; without an event it goes to the first free spot. */
  beginFromInventory: (buildingId: string, event?: ReactPointerEvent) => void;
  canUndo: boolean;
  drag: DragState | null;
  pinAllPlaced: () => void;
  rotate: (index?: number) => void;
  select: (index: number) => void;
  selected: number;
  stash: (index?: number) => void;
  stashAllUnpinned: () => void;
  svgRef: RefObject<SVGSVGElement | null>;
  togglePin: (index?: number) => void;
  trayRef: RefObject<HTMLDivElement | null>;
  undo: () => void;
}

interface EditorProps {
  dispatch: Dispatch<Action>;
  editing: boolean;
  /** The building under the pointer, or -1: the shortcut target when nothing is selected. */
  hovered: number;
  input: EngineInput;
  iso: boolean;
  /** The layout on the map; null when there is none. */
  layout: Layout | null;
  onNotice: (message: string) => void;
  setEditing: (editing: boolean) => void;
  setup: CitySetup;
}

interface History {
  /** The setup the last edit or undo produced; any other setup means the history is stale. */
  after: CitySetup | null;
  /** Earlier setups, newest last. */
  stack: CitySetup[];
}

/** Typing in a field, or a dialog in front: shortcuts stay out of the way. */
const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName) ||
    target.closest("[role=dialog],[role=alertdialog],[role=listbox]") !== null
  );
};

const isOver = (element: Element | null, x: number, y: number): boolean => {
  if (!element) {
    return false;
  }
  const bounds = element.getBoundingClientRect();
  return (
    x >= bounds.left &&
    x <= bounds.right &&
    y >= bounds.top &&
    y <= bounds.bottom
  );
};

/** Grid steps per arrow key; y grows upwards on the map. */
const ARROWS: Readonly<Record<string, Point>> = {
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
};

const plural = (count: number): string =>
  `${count} building${count === 1 ? "" : "s"}`;

/**
 * Edit mode: drag buildings on the map, stash them in the inventory, rotate and pin them,
 * with keyboard shortcuts (E, R, S, P, arrows, Esc, ⌘/Ctrl+Z). Every edit is stored at once
 * as the city's result, so Continue starts from it.
 */
// oxlint-disable-next-line max-lines-per-function, max-statements -- one hook keeps the drag, keyboard and undo state together
export const useLayoutEditor = (props: EditorProps): LayoutEditor => {
  const { dispatch, editing, hovered, input, layout, onNotice, setup } = props;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const [selected, setSelected] = useState(NONE);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [history, setHistory] = useState<History>({ after: null, stack: [] });
  const [wasEditing, setWasEditing] = useState(editing);
  /** Occupancy without the dragged building, computed once per drag. */
  const occupancyRef = useRef<Int16Array | null>(null);
  /** Pointer position relative to the dragged building's origin, in tiles. */
  const grabRef = useRef<Point>([0, 0]);
  const pointerRef = useRef<Point | null>(null);

  if (wasEditing !== editing) {
    setWasEditing(editing);
    if (!editing) {
      setDrag(null);
      setSelected(NONE);
    }
  }
  const undoStack = history.after === setup ? history.stack : [];

  const pinOf = (index: number, next: Layout): Pin => [
    next.px[index] + input.x0,
    next.py[index] + input.y0,
    next.rot[index],
  ];

  const commit = (next: Layout, pins: PinChange[] = []): void => {
    const updated = commitEdit(toStoredResult(next, input), pins)(setup);
    setHistory({
      after: updated,
      stack: [...undoStack.slice(1 - UNDO_LIMIT), setup],
    });
    dispatch({ type: "update-city", update: () => updated });
  };

  /** Keeps a pinned building pinned at its new spot. */
  const followPin = (index: number, next: Layout): PinChange[] => {
    const item = input.items[index];
    return item.lock
      ? [{ index: item.index, pin: pinOf(index, next), row: item.row }]
      : [];
  };

  const undo = (): void => {
    const previous = undoStack.at(-1);
    if (!previous) {
      return;
    }
    setHistory({ after: previous, stack: undoStack.slice(0, -1) });
    dispatch({ type: "update-city", update: () => previous });
  };

  /** The building a shortcut acts on: dragged, else selected, else hovered. */
  const targetOf = (index?: number): number => {
    if (index !== undefined) {
      return index;
    }
    if (drag) {
      return drag.index;
    }
    return selected === NONE ? hovered : selected;
  };

  const stash = (index?: number): void => {
    const target = targetOf(index);
    if (!layout || target === NONE) {
      return;
    }
    if (drag?.index === target) {
      setDrag(null);
    }
    if (!layout.placed[target]) {
      return;
    }
    const item = input.items[target];
    commit(
      stashItem(layout, target),
      item.lock ? [{ index: item.index, pin: null, row: item.row }] : []
    );
    setSelected(NONE);
    if (item.lock) {
      onNotice(
        `${nameOf(item.buildingId)} was unpinned: the search places buildings from the inventory.`
      );
    }
  };

  const togglePin = (index?: number): void => {
    const target = targetOf(index);
    if (!layout || target === NONE || !layout.placed[target]) {
      return;
    }
    const item = input.items[target];
    const pin = item.lock ? null : pinOf(target, layout);
    commit(layout, [{ index: item.index, pin, row: item.row }]);
    onNotice(pin ? "Pinned: the search won't move it." : "Unpinned.");
  };

  const pinAllPlaced = (): void => {
    if (!layout) {
      return;
    }
    const pins = input.items.flatMap((item, index) =>
      layout.placed[index] && !item.lock
        ? [{ index: item.index, pin: pinOf(index, layout), row: item.row }]
        : []
    );
    if (pins.length === 0) {
      onNotice("Every building on the map is already pinned.");
      return;
    }
    commit(layout, pins);
    onNotice(`Pinned ${plural(pins.length)}.`);
  };

  const stashAllUnpinned = (): void => {
    if (!layout) {
      return;
    }
    let next = layout;
    let count = 0;
    for (const [index, item] of input.items.entries()) {
      if (next.placed[index] && !item.lock) {
        next = stashItem(next, index);
        count += 1;
      }
    }
    if (count === 0) {
      onNotice("No unpinned buildings on the map.");
      return;
    }
    commit(next);
    setSelected(NONE);
    onNotice(`Moved ${plural(count)} to the inventory.`);
  };

  /** Where the dragged building would go for a pointer at `tile`. */
  const candidateAt = (current: DragState, tile: Point): DragState => {
    const x = Math.round(tile[0] - grabRef.current[0]);
    const y = Math.round(tile[1] - grabRef.current[1]);
    const occupancy = occupancyRef.current;
    const valid =
      occupancy !== null &&
      canPlaceAt(input, occupancy, current.index, x, y, current.rot);
    return { ...current, valid, x, y };
  };

  const tileOf = (clientX: number, clientY: number): Point | null => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) {
      return null;
    }
    const point = new DOMPoint(clientX, clientY).matrixTransform(
      matrix.inverse()
    );
    return unprojectPoint(point.x, point.y, input.H, 1, props.iso);
  };

  const grabCentre = (index: number, rot: number): void => {
    const [w, h] = itemDims(input.items[index], rot);
    grabRef.current = [w / 2, h / 2];
  };

  const rotate = (index?: number): void => {
    if (drag && (index === undefined || index === drag.index)) {
      const item = input.items[drag.index];
      if (item.w === item.h) {
        return;
      }
      const rot = drag.rot ? 0 : 1;
      grabCentre(drag.index, rot);
      const turned = { ...drag, rot };
      setDrag(
        pointerRef.current ? candidateAt(turned, pointerRef.current) : turned
      );
      return;
    }
    const target = targetOf(index);
    if (!layout || target === NONE || !layout.placed[target]) {
      return;
    }
    const item = input.items[target];
    if (item.w === item.h) {
      onNotice("Square buildings look the same either way.");
      return;
    }
    const next = rotateItem(input, layout, target);
    if (!next) {
      onNotice("No room to turn it here: drag it somewhere with space.");
      return;
    }
    commit(next, followPin(target, next));
  };

  const nudge = (dx: number, dy: number): void => {
    if (!layout || selected === NONE || !layout.placed[selected]) {
      return;
    }
    const next = moveItem(
      input,
      layout,
      selected,
      layout.px[selected] + dx,
      layout.py[selected] + dy,
      layout.rot[selected]
    );
    if (next) {
      commit(next, followPin(selected, next));
    }
  };

  const startDrag = (
    state: DragState,
    clientX: number,
    clientY: number
  ): void => {
    if (!layout) {
      return;
    }
    occupancyRef.current = occupancyOf(input, layout, state.index);
    const tile = tileOf(clientX, clientY);
    pointerRef.current = tile;
    setDrag(tile && state.source === "map" ? candidateAt(state, tile) : state);
  };

  const beginDrag = (index: number, event: ReactPointerEvent): void => {
    if (!layout || drag || event.button !== 0) {
      return;
    }
    event.preventDefault();
    setSelected(index);
    const tile = tileOf(event.clientX, event.clientY);
    grabRef.current = tile
      ? [tile[0] - layout.px[index], tile[1] - layout.py[index]]
      : [0, 0];
    startDrag(
      {
        carry: false,
        index,
        moved: false,
        overTray: false,
        rot: layout.rot[index],
        source: "map",
        valid: true,
        x: layout.px[index],
        y: layout.py[index],
      },
      event.clientX,
      event.clientY
    );
  };

  const beginFromInventory = (
    buildingId: string,
    event?: ReactPointerEvent
  ): void => {
    if (!layout || drag) {
      return;
    }
    const index = input.items.findIndex(
      (item, itemIndex) =>
        item.buildingId === buildingId && !layout.placed[itemIndex]
    );
    if (index === NONE) {
      return;
    }
    if (!event) {
      const next = placeFirstFit(input, layout, index);
      if (!next) {
        onNotice(`No free spot fits ${nameOf(buildingId)}.`);
        return;
      }
      commit(next, followPin(index, next));
      setSelected(index);
      return;
    }
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const rot = layout.rot[index];
    grabCentre(index, rot);
    startDrag(
      {
        carry: false,
        index,
        moved: false,
        overTray: true,
        rot,
        source: "inventory",
        valid: false,
        x: 0,
        y: 0,
      },
      event.clientX,
      event.clientY
    );
  };

  /** Ends a drag: stash over the tray, place on a free spot, otherwise snap back. */
  const drop = (current: DragState): void => {
    setDrag(null);
    if (!layout) {
      return;
    }
    if (current.overTray) {
      if (current.source === "map") {
        stash(current.index);
      }
      return;
    }
    const isSameSpot =
      current.source === "map" &&
      current.x === layout.px[current.index] &&
      current.y === layout.py[current.index] &&
      current.rot === layout.rot[current.index];
    if (!current.valid || isSameSpot) {
      return;
    }
    const next = moveItem(
      input,
      layout,
      current.index,
      current.x,
      current.y,
      current.rot
    );
    if (next) {
      commit(next, followPin(current.index, next));
      setSelected(current.index);
    }
  };

  const onPointerMove = useEffectEvent((event: PointerEvent): void => {
    if (!drag) {
      return;
    }
    const overTray = isOver(trayRef.current, event.clientX, event.clientY);
    const tile = tileOf(event.clientX, event.clientY);
    pointerRef.current = tile;
    const next = tile ? candidateAt(drag, tile) : drag;
    const hasLeft =
      drag.source === "inventory"
        ? !overTray
        : next.x !== drag.x || next.y !== drag.y;
    setDrag({ ...next, moved: drag.moved || hasLeft, overTray });
  });

  const onPointerUp = useEffectEvent((event: PointerEvent): void => {
    if (!drag) {
      return;
    }
    const overTray = isOver(trayRef.current, event.clientX, event.clientY);
    if (drag.carry) {
      // A click while carrying: place it, put it back in the tray, or keep carrying.
      if (overTray || drag.valid) {
        drop({ ...drag, overTray });
      }
      return;
    }
    if (!drag.moved) {
      setDrag(drag.source === "inventory" ? { ...drag, carry: true } : null);
      return;
    }
    drop({ ...drag, overTray });
  });

  /** Shortcuts while editing; returns whether the key was handled. */
  const editKey = (event: KeyboardEvent): boolean => {
    const arrow = ARROWS[event.key];
    if (arrow) {
      const step = event.shiftKey ? NUDGE_FAR : 1;
      nudge(arrow[0] * step, arrow[1] * step);
      return true;
    }
    switch (event.key.toLowerCase()) {
      case "r": {
        rotate();
        return true;
      }
      case "s": {
        stash();
        return true;
      }
      case "p": {
        togglePin();
        return true;
      }
      case "escape": {
        if (drag) {
          setDrag(null);
        } else {
          setSelected(NONE);
        }
        return true;
      }
      default: {
        return false;
      }
    }
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent): void => {
    if (event.defaultPrevented || isTypingTarget(event.target)) {
      return;
    }
    const key = event.key.toLowerCase();
    const command = event.metaKey || event.ctrlKey;
    if (command && key === "z" && !event.shiftKey && editing) {
      event.preventDefault();
      undo();
      return;
    }
    if (command || event.altKey) {
      return;
    }
    if (key === "e") {
      event.preventDefault();
      props.setEditing(!editing);
      return;
    }
    if (editing && editKey(event)) {
      event.preventDefault();
    }
  });

  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) {
      return;
    }
    const onMove = (event: PointerEvent): void => {
      onPointerMove(event);
    };
    const onUp = (event: PointerEvent): void => {
      onPointerUp(event);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    return () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
    };
  }, [isDragging]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      onKeyDown(event);
    };
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
    };
  }, []);

  return {
    beginDrag,
    beginFromInventory,
    canUndo: undoStack.length > 0,
    drag,
    pinAllPlaced,
    rotate,
    select: setSelected,
    selected,
    stash,
    stashAllUnpinned,
    svgRef,
    togglePin,
    trayRef,
    undo,
  };
};
