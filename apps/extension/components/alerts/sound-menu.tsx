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

/** The menu's values that aren't the id of a sound, which is never as short. */
const BROWSER_DEFAULT = "";
const INHERITED = "-";

const soundName = (
  soundId: string | null | undefined,
  sounds: SoundLibrary
): string => sounds[soundId ?? ""]?.name ?? "Browser default";

/** Picks the sound of one alert or group, or adds a new one. Each choice is played once. */
export const SoundMenu = ({
  description,
  inherited,
  onChange,
  onProblem,
  soundId,
  sounds,
}: {
  /** The alert, in words. */
  description: string;
  /** The sound that counts without a choice; left out where there is nothing to fall back to. */
  inherited?: { soundId: string | null | undefined };
  /** Null is the browser's own sound, undefined the inherited one. */
  onChange: (soundId?: string | null) => void;
  /** Says why a file can't be used, or null when that is over. */
  onProblem: (problem: string | null) => void;
  soundId: string | null | undefined;
  sounds: SoundLibrary;
}) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [isAdding, setIsAdding] = useState(false);
  const inheritedName =
    inherited === undefined
      ? null
      : `Group default (${soundName(inherited.soundId, sounds)})`;
  const isInherited = inheritedName !== null && soundId === undefined;
  // A deleted sound counts as the browser's own.
  const ownValue =
    sounds[soundId ?? ""] === undefined ? BROWSER_DEFAULT : soundId;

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
              aria-label={`Sound: ${description}, ${isInherited ? inheritedName : soundName(soundId, sounds)}`}
              disabled={isAdding}
              className="max-w-full"
              size="sm"
              variant="outline"
            />
          }
        >
          <Music aria-hidden data-icon="inline-start" />
          <span className="truncate">
            {isInherited ? inheritedName : soundName(soundId, sounds)}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuRadioGroup
            onValueChange={(value: string) => {
              onProblem(null);
              if (value === INHERITED) {
                onChange();
              } else {
                onChange(value === BROWSER_DEFAULT ? null : value);
              }
            }}
            value={isInherited ? INHERITED : ownValue}
          >
            {inheritedName !== null && (
              <DropdownMenuRadioItem closeOnClick value={INHERITED}>
                {inheritedName}
              </DropdownMenuRadioItem>
            )}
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
