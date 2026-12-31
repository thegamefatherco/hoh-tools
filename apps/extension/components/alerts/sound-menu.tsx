import { Button } from "@hoh-tools/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { Music, Plus } from "lucide-react";
import { useRef, useState } from "react";

import { addSound, previewSound } from "@/lib/alerts/sound-library";
import type { SoundLibrary } from "@/lib/alerts/sound-library";

/** The menu's value for the browser's own sound; the ids of sounds are never empty. */
const BROWSER_DEFAULT = "";

/** Picks the sound of one alert, or adds a new one. Each choice is played once. */
export const SoundMenu = ({
  description,
  onChange,
  onProblem,
  soundId,
  sounds,
}: {
  /** The alert, in words. */
  description: string;
  onChange: (soundId: string | undefined) => void;
  /** Says why a file can't be used, or null when that is over. */
  onProblem: (problem: string | null) => void;
  soundId: string | undefined;
  sounds: SoundLibrary;
}) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const selected = soundId === undefined ? undefined : sounds[soundId];

  const add = async (file: File): Promise<void> => {
    onProblem(null);
    setIsAdding(true);
    try {
      const result = await addSound(file).finally(() => {
        setIsAdding(false);
      });
      if ("problem" in result) {
        onProblem(result.problem);
        return;
      }
      onChange(result.id);
      void previewSound(result.sound);
    } catch (error) {
      console.error("[hoh-tools] Could not add the sound", error);
      onProblem("Could not add the sound.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={`Sound: ${description}`}
              disabled={isAdding}
              size="icon-sm"
              title={`Sound: ${selected?.name ?? "browser default"}`}
              variant="ghost"
            />
          }
        >
          <Music aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuRadioGroup
            onValueChange={(value: string) => {
              onProblem(null);
              onChange(value === BROWSER_DEFAULT ? undefined : value);
            }}
            // A deleted sound counts as the browser's own.
            value={selected === undefined ? BROWSER_DEFAULT : soundId}
          >
            <DropdownMenuRadioItem closeOnClick value={BROWSER_DEFAULT}>
              Browser default
            </DropdownMenuRadioItem>
            {Object.entries(sounds).map(([id, sound]) => (
              <DropdownMenuRadioItem
                closeOnClick
                key={id}
                onClick={() => {
                  void previewSound(sound);
                }}
                value={id}
              >
                <span className="truncate">{sound.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              fileInput.current?.click();
            }}
          >
            <Plus aria-hidden />
            Add a sound…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Outside the menu, which is gone by the time a file is picked. */}
      <input
        accept="audio/*"
        aria-label={`Sound file: ${description}`}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared, so picking the same file again counts as a change.
          event.target.value = "";
          if (file !== undefined) {
            void add(file);
          }
        }}
        ref={fileInput}
        type="file"
      />
    </>
  );
};
