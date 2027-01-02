import type { RawCity } from "@hoh-tools/city-layout/data";
import type { EngineInput } from "@hoh-tools/city-layout/input";
import { spaceSummary } from "@hoh-tools/city-layout/input";
import { addToInventory, limitViolations } from "@hoh-tools/city-layout/setup";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { Alert, AlertDescription } from "@hoh-tools/ui/components/alert";
import { CollapsibleSection } from "@hoh-tools/ui/components/collapsible-section";
import { TriangleAlert } from "lucide-react";
import type { Dispatch } from "react";

import { BuildingPicker } from "./building-picker";
import { InventoryList } from "./inventory-list";
import { setInventory } from "./state";
import type { Action } from "./state";
import { nameOf } from "./use-city-layout";

const TIGHT_SHARE = 0.93;

const SpaceSummary = ({
  input,
  setup,
}: {
  input: EngineInput;
  setup: CitySetup;
}) => {
  const space = spaceSummary(input);
  const violations = limitViolations(setup.inv);
  const doesNotFit =
    space.needLand > space.land || space.needWater > space.water;
  const isTight = !doesNotFit && space.needLand > TIGHT_SHARE * space.land;
  const isError = doesNotFit || violations.length > 0;
  return (
    <Alert variant={isError ? "destructive" : "default"}>
      {isError || isTight ? (
        <TriangleAlert
          className={isTight && !isError ? "text-fb-orange" : ""}
        />
      ) : null}
      <AlertDescription className={isError ? "" : "text-foreground"}>
        <p>
          Land: <strong>{space.needLand}</strong> tiles needed /{" "}
          <strong>{space.land}</strong> free
          {space.water > 0 || space.needWater > 0 ? (
            <>
              {" "}
              · Water: <strong>{space.needWater}</strong> /{" "}
              <strong>{space.water}</strong>
            </>
          ) : null}
        </p>
        {doesNotFit ? (
          <p>
            Doesn't fit: unlock more expansions or remove buildings, otherwise
            some will be left out.
          </p>
        ) : null}
        {isTight ? (
          <p>Very tight: packing may fail even though the tile count works.</p>
        ) : null}
        {violations.length > 0 ? (
          <p>Over the limit: {violations.join(", ")} (max 1 per city).</p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
};

/** Building picker, inventory and space summary. */
export const BuildingsPanel = ({
  city,
  dispatch,
  input,
  onNotice,
  setup,
}: {
  city: RawCity;
  dispatch: Dispatch<Action>;
  input: EngineInput;
  onNotice: (message: string) => void;
  setup: CitySetup;
}) => {
  const add = (id: string, quantity: number): void => {
    const outcome = addToInventory(setup.inv, id, quantity, nameOf);
    dispatch({ type: "update-city", update: setInventory(outcome.inventory) });
    if (outcome.notice) {
      onNotice(outcome.notice);
    }
  };

  return (
    <CollapsibleSection
      meta={`${input.items.length} buildings`}
      title="Buildings"
    >
      <BuildingPicker city={city} inventory={setup.inv} onAdd={add} />
      <InventoryList
        city={city}
        dispatch={dispatch}
        onNotice={onNotice}
        setup={setup}
      />
      <SpaceSummary input={input} setup={setup} />
      <p className="text-muted-foreground text-xs/relaxed">
        List everything that sits in the city: city hall, barracks and specials
        take space even without a culture effect. Culture values are editable
        per row (needed for evolving buildings). Drag the handles to reorder the
        list; the order is only for you and doesn't change the optimization.
      </p>
    </CollapsibleSection>
  );
};
