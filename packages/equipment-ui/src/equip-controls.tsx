import { heroName } from "@hoh-tools/equipment/data";
import { Alert, AlertTitle } from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hoh-tools/ui/components/dialog";
import { Progress } from "@hoh-tools/ui/components/progress";
import { Check, Shirt, Square } from "lucide-react";
import { useState } from "react";

import type { EquipMove, EquipPlan } from "./equip-plan.ts";
import type { EquipRunState } from "./use-equip-run.ts";

const PERCENT = 100;

/** Equipping recommended builds, when the game can be told. */
export interface Equipping {
  isBusy: boolean;
  onEquip: (moves: readonly EquipMove[]) => void;
}

/** Equips builds in the game, after saying what changes. Disabled when they are worn already. */
export const EquipButton = ({
  isBusy,
  label,
  onEquip,
  plan,
  title,
}: {
  isBusy: boolean;
  label: string;
  onEquip: (moves: readonly EquipMove[]) => void;
  plan: EquipPlan;
  /** Heading of the confirmation: "Equip the whole team?". */
  title: string;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const { losers, moves } = plan;
  const count = moves.length;
  return (
    <>
      <Button
        disabled={isBusy || count === 0}
        onClick={() => {
          setIsOpen(true);
        }}
        size="sm"
        variant="outline"
      >
        {count === 0 ? (
          <Check aria-hidden data-icon="inline-start" />
        ) : (
          <Shirt aria-hidden data-icon="inline-start" />
        )}
        {count === 0 ? "Equipped" : label}
      </Button>
      <Dialog onOpenChange={setIsOpen} open={isOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {count} {count === 1 ? "piece changes" : "pieces change"} in the
              game. Pieces that come off go back to your inventory.
            </DialogDescription>
          </DialogHeader>
          {losers.length > 0 && (
            <p className="text-warning">
              Takes pieces from {losers.map(heroName).join(", ")}.
            </p>
          )}
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              disabled={isBusy || count === 0}
              onClick={() => {
                setIsOpen(false);
                onEquip(moves);
              }}
            >
              Equip {count} {count === 1 ? "piece" : "pieces"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

/** Progress of an equip run, then how it ended. */
export const EquipStatus = ({
  onStop,
  state,
}: {
  onStop: () => void;
  state: EquipRunState;
}) => {
  if (state.status === "idle") {
    return null;
  }
  if (state.status === "over") {
    return (
      <Alert
        role={state.isError ? "alert" : "status"}
        variant={state.isError ? "destructive" : "default"}
      >
        <AlertTitle>{state.message}</AlertTitle>
      </Alert>
    );
  }
  return (
    <div className="border-border flex flex-col gap-2 border p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="tabular-nums" role="status">
          Equipping: {state.done} of {state.total}
        </span>
        <Button
          disabled={state.isStopping}
          onClick={onStop}
          size="sm"
          variant="outline"
        >
          <Square aria-hidden data-icon="inline-start" />
          {state.isStopping ? "Stopping…" : "Stop"}
        </Button>
      </div>
      <Progress
        aria-label="Equipping"
        value={Math.round((state.done / state.total) * PERCENT)}
      />
    </div>
  );
};
