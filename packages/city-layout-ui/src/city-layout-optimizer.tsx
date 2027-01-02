import { compareCategories } from "@hoh-tools/city-layout/data";
import { weightOf } from "@hoh-tools/city-layout/input";
import { Alert, AlertDescription } from "@hoh-tools/ui/components/alert";
import { Field, FieldLabel } from "@hoh-tools/ui/components/field";
import { PageHeader } from "@hoh-tools/ui/components/page-header";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { TooltipProvider } from "@hoh-tools/ui/components/tooltip";
import { useId } from "react";

import { BuildingsPanel } from "./buildings-panel";
import { CityPicker } from "./city-picker";
import { ExpansionsPanel } from "./expansions-panel";
import { GameSyncBanner } from "./game-sync-banner";
import { LayoutMap } from "./layout-map";
import { MoreMenu } from "./more-menu";
import { ObjectivePanel } from "./objective-panel";
import type { OptimizerWorker } from "./optimizer-client";
import { PresetsDialog } from "./presets-dialog";
import { RunBar } from "./run-bar";
import { StatChips } from "./stat-chips";
import { useCityLayout } from "./use-city-layout";
import { useGameImport } from "./use-game-import";
import type { GameCities } from "./use-game-import";
import { usePresets } from "./use-presets";

/**
 * The optimizer page (client-only). `createWorker` must be module-level; `gameCities` comes
 * from the extension only.
 */
export const CityLayoutOptimizer = ({
  createWorker,
  gameCities,
}: {
  createWorker: () => OptimizerWorker;
  gameCities?: GameCities;
}) => {
  const cityId = useId();
  const layout = useCityLayout(createWorker);
  const {
    dismiss: handleGameDismiss,
    importNow: handleGameImport,
    pending: gameCapture,
  } = useGameImport(layout, gameCities);
  const presets = usePresets();
  const {
    load: handleLoad,
    setEditing: handleEditingChange,
    showNotice: handleNotice,
    start: handleStart,
    stop: handleStop,
    switchCity: handleCityChange,
  } = layout;
  const {
    city,
    dispatch,
    dispatchCancelling,
    evaluation,
    input,
    run,
    setup,
    state,
  } = layout;

  const weighted = (category: string): boolean =>
    weightOf(setup.weights, category) > 0;
  const reports =
    evaluation.kind === "ready"
      ? evaluation.report.categories
          .filter((report) => weighted(report.category))
          .toSorted((left, right) =>
            compareCategories(left.category, right.category)
          )
      : [];
  let placeholder: string | null = null;
  if (evaluation.kind === "empty") {
    placeholder = "No result yet: set up the city and press Optimize";
  } else if (reports.length === 0) {
    placeholder = "Nothing in this layout benefits from culture";
  }
  /** The map shows a finished layout the search can go on from. */
  const canContinue = evaluation.kind === "ready" && !layout.isPreview;
  const legendCategories = Object.keys(input.norm)
    .filter(weighted)
    .toSorted(compareCategories);

  return (
    <TooltipProvider>
      <div className="@container mx-auto w-full max-w-[96rem] px-4">
        {/* With two columns it fills the page exactly (100cqh), and each column scrolls on its own. */}
        <div className="flex flex-col gap-4 py-4 @4xl:h-[100cqh]">
          <PageHeader
            actions={
              <>
                <PresetsDialog
                  city={city.id}
                  onApply={(preset) => {
                    dispatchCancelling({
                      city: preset.city,
                      setup: preset.setup,
                      type: "apply-preset",
                    });
                    handleNotice(`Loaded preset “${preset.name}”.`);
                  }}
                  presets={presets}
                  setup={setup}
                />
                <MoreMenu
                  city={city.id}
                  isInGame={gameCities?.[city.id] !== undefined}
                  onLoad={handleLoad}
                  onResetAll={() => {
                    dispatchCancelling({ type: "reset-all" });
                    handleNotice("All cities were reset.");
                  }}
                  onResetCity={() => {
                    dispatchCancelling({ type: "reset-city" });
                    handleNotice("This city was reset.");
                  }}
                  state={state}
                />
              </>
            }
            description="Place your buildings where culture boosts the resources you care about most. Results are good, not provably optimal."
            title="City layout optimizer"
          />
          {gameCapture ? (
            <GameSyncBanner
              capture={gameCapture}
              onDismiss={handleGameDismiss}
              onImport={handleGameImport}
              running={run.running}
            />
          ) : null}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <Field className="w-auto">
              <FieldLabel className="text-muted-foreground" htmlFor={cityId}>
                City
              </FieldLabel>
              <CityPicker
                id={cityId}
                onChange={handleCityChange}
                value={city.id}
              />
            </Field>
            <StatChips placeholder={placeholder} reports={reports} />
          </div>
          <RunBar
            canContinue={canContinue}
            inventoryCount={
              canContinue && evaluation.kind === "ready"
                ? evaluation.report.unplaced.length
                : 0
            }
            onStart={handleStart}
            onStop={handleStop}
            run={run}
          />

          {layout.notice ? (
            <Alert role="status">
              <AlertDescription className="text-foreground">
                {layout.notice}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 @4xl:min-h-0 @4xl:flex-1 @4xl:grid-cols-[minmax(18rem,26rem)_minmax(0,1fr)] @4xl:grid-rows-[minmax(0,1fr)]">
            <ScrollArea
              contentClassName="grid content-start gap-3 data-has-overflow-y:pr-3"
              render={<aside />}
            >
              <ExpansionsPanel
                city={city}
                dispatch={dispatch}
                onNotice={handleNotice}
                setup={setup}
              />
              <BuildingsPanel
                city={city}
                dispatch={dispatch}
                input={input}
                onNotice={handleNotice}
                setup={setup}
              />
              <ObjectivePanel
                dispatch={dispatch}
                input={input}
                options={state.opts}
                setup={setup}
              />
            </ScrollArea>
            <ScrollArea
              aria-label="Layout"
              contentClassName="flex flex-col data-has-overflow-y:pr-3 @4xl:min-h-full"
              render={<section />}
            >
              <LayoutMap
                categories={legendCategories}
                city={city}
                dispatch={dispatch}
                editing={layout.editing}
                evaluation={evaluation}
                input={input}
                isPreview={layout.isPreview}
                onEditingChange={handleEditingChange}
                onNotice={handleNotice}
                running={run.running}
                setup={setup}
                view={state.view}
              />
            </ScrollArea>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
};
