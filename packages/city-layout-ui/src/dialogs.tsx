import { serializeState } from "@hoh-tools/city-layout/setup";
import type { SavedState } from "@hoh-tools/city-layout/setup";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@hoh-tools/ui/components/dialog";
import { Textarea } from "@hoh-tools/ui/components/textarea";
import { useRef, useState } from "react";
import type { ChangeEvent } from "react";

export const ModelNotesDialog = () => (
  <Dialog>
    <DialogTrigger
      render={
        <Button
          size="sm"
          title="How the numbers are calculated"
          variant="outline"
        />
      }
    >
      Model notes
    </DialogTrigger>
    <DialogContent className="max-h-[85svh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>How the numbers are calculated</DialogTitle>
        <DialogDescription>
          These are assumptions; the game files don't confirm all of them.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <ul className="grid list-disc gap-2 pl-4 text-xs/relaxed">
          <li>
            <strong>Culture reach:</strong> a site with range <em>r</em> covers
            its footprint plus a ring <em>r</em> tiles wide, diagonals included.
            A building gets the site's full points if <em>any</em> of its tiles
            is in that zone. Points from different sites add up; each site
            counts once per building.
          </li>
          <li>
            <strong>Bonus size:</strong> homes, farms and other resource
            buildings have a rate per happiness point. Across 446 buildings,
            rate × max happiness × cycle hours ≈ 100% of base output, so it's
            read as <em>extra output per hour per point</em>: a fully happy
            building roughly doubles.
          </li>
          <li>
            <strong>Tiers:</strong> by default the bonus pays out in steps at ⅓,
            ⅔ and full max happiness. One point short of a step pays nothing for
            that step. Switch to "Linear" if that's wrong.
          </li>
          <li>
            <strong>Workshops</strong> have a single effect; effect × max
            happiness ≈ 30, treated as +30% output at full happiness.{" "}
            <strong>Barracks</strong> effect × max grows with level (10 → 167)
            and the files don't say what it multiplies, so barracks are weighted
            0 by default.
          </li>
          <li>
            <strong>Limits:</strong> one City Hall and one barracks of each type
            per city. These limits aren't in the definition files, so they're
            applied as stated rules.
          </li>
          <li>
            <strong>City culture areas</strong> (Arabia, Egypt event) give their
            points to buildings on them; touching vs fully inside is a setting
            because the files don't say.
          </li>
          <li>
            <strong>Evolving buildings</strong> have culture values that aren't
            in the files: enter them on the building's row.
          </li>
          <li>
            <strong>Map orientation:</strong> the first expansion sits at the
            top-right; each expansion square is expansion size × expansion size
            tiles (4×4 in the Capital).
          </li>
          <li>
            <strong>The search is heuristic</strong> (simulated annealing with
            ruin-and-rebuild moves, several workers in parallel). Results vary
            by a few percent between runs; use "Continue" or more time for the
            last few percent.
          </li>
        </ul>
      </DialogBody>
    </DialogContent>
  </Dialog>
);

export const SaveLoadDialog = ({
  onLoad,
  state,
}: {
  /** Returns an error message, or null when the setup was loaded. */
  onLoad: (text: string) => string | null;
  state: SavedState;
}) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{
    error: boolean;
    text: string;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (value: string): void => {
    const error = onLoad(value);
    if (error === null) {
      setOpen(false);
    } else {
      setMessage({ error: true, text: `Could not read setup: ${error}` });
    }
  };

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ error: false, text: "Copied to clipboard." });
    } catch {
      textareaRef.current?.select();
      setMessage({
        error: false,
        text: "Clipboard blocked: the text is selected, copy it manually.",
      });
    }
  };

  const readFile = async (
    event: ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const [file] = event.target.files ?? [];
    event.target.value = "";
    if (!file) {
      return;
    }
    const content = await file.text();
    setText(content);
    apply(content);
  };

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setText(serializeState(state));
          setMessage(null);
        }
      }}
      open={open}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        Save / load
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Save / load setup</DialogTitle>
          <DialogDescription>
            Your setup saves automatically. Copy the JSON to keep a backup or
            move it to another device, then paste it here and press Load.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Setup JSON"
          className="h-48 font-mono text-xs"
          onChange={(event) => {
            setText(event.target.value);
          }}
          placeholder="Setup JSON"
          ref={textareaRef}
          spellCheck={false}
          value={text}
        />
        {message ? (
          <p
            aria-live="polite"
            className={message.error ? "text-destructive text-xs" : "text-xs"}
          >
            {message.text}
          </p>
        ) : null}
        <DialogFooter>
          <input
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              void readFile(event);
            }}
            ref={fileRef}
            type="file"
          />
          <Button
            onClick={() => {
              void copy();
            }}
            variant="outline"
          >
            Copy
          </Button>
          <Button
            onClick={() => {
              fileRef.current?.click();
            }}
            variant="outline"
          >
            Load a file…
          </Button>
          <Button
            onClick={() => {
              apply(text);
            }}
          >
            Load from box
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const ResetDialog = ({
  onResetAll,
  onResetCity,
}: {
  onResetAll: () => void;
  onResetCity: () => void;
}) => (
  <Dialog>
    <DialogTrigger render={<Button size="sm" variant="destructive" />}>
      Reset
    </DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Reset</DialogTitle>
        <DialogDescription>
          This can't be undone (copy your setup from Save / load first if you
          want a backup).
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <DialogClose
          onClick={onResetAll}
          render={<Button variant="destructive" />}
        >
          Reset all cities
        </DialogClose>
        <DialogClose
          onClick={onResetCity}
          render={<Button variant="destructive" />}
        >
          Reset this city
        </DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
