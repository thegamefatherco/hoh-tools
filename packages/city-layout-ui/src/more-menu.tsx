import { cityLabel } from "@hoh-tools/city-layout/label";
import type { SavedState } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { ArrowDownUp, Ellipsis, Info, RotateCcw } from "lucide-react";
import { useState } from "react";

import { ModelNotesDialog, ResetDialog, SaveLoadDialog } from "./dialogs";

type OpenDialog = "notes" | "reset-all" | "reset-city" | "save";

/** What is rarely needed, and what shouldn't be pressed by accident. */
export const MoreMenu = ({
  city,
  isInGame,
  onLoad,
  onResetAll,
  onResetCity,
  state,
}: {
  /** The id of the city that is shown. */
  city: string;
  /** The city was read from the game, which fills it again after a reset. */
  isInGame: boolean;
  /** Returns an error message, or null when the setup was loaded. */
  onLoad: (text: string) => string | null;
  onResetAll: () => void;
  onResetCity: () => void;
  state: SavedState;
}) => {
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const close = (): void => {
    setOpen(null);
  };
  const name = cityLabel(city);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>
          <Ellipsis aria-hidden data-icon="inline-start" />
          More
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() => {
                setOpen("save");
              }}
            >
              <ArrowDownUp aria-hidden />
              Save / load…
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setOpen("notes");
              }}
            >
              <Info aria-hidden />
              How the numbers work…
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              onClick={() => {
                setOpen("reset-city");
              }}
              variant="destructive"
            >
              <RotateCcw aria-hidden />
              Reset {name}…
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setOpen("reset-all");
              }}
              variant="destructive"
            >
              <RotateCcw aria-hidden />
              Reset all cities…
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {open === "notes" && <ModelNotesDialog onClose={close} />}
      {open === "save" && (
        <SaveLoadDialog onClose={close} onLoad={onLoad} state={state} />
      )}
      {open === "reset-city" && (
        <ResetDialog
          confirmLabel={`Reset ${name}`}
          description={`This removes the buildings, expansions, weights and layout you set up for ${name}. ${isInGame ? "The city is then filled from your game again. " : ""}Your other cities and your presets stay. It can't be undone.`}
          onClose={close}
          onConfirm={onResetCity}
          title={`Reset ${name}?`}
        />
      )}
      {open === "reset-all" && (
        <ResetDialog
          confirmLabel="Reset all cities"
          description="This removes the buildings, expansions, weights and layouts of every city. Your presets stay. It can't be undone: copy your setup from Save / load first if you want a backup."
          onClose={close}
          onConfirm={onResetAll}
          title="Reset all cities?"
        />
      )}
    </>
  );
};
