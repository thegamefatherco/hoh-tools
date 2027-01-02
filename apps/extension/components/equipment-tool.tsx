import { ConfirmButton } from "@hoh-tools/equipment-ui/confirm-button";
import { EquipmentAdvisor } from "@hoh-tools/equipment-ui/equipment-advisor";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { CollapsibleSection } from "@hoh-tools/ui/components/collapsible-section";
import { Label } from "@hoh-tools/ui/components/label";
import { Download, Trash2 } from "lucide-react";
import { useId } from "react";

import { useCaptureLog } from "@/hooks/use-capture-log";
import { useGameEquipment } from "@/hooks/use-game-equipment";
import type { CaptureLogEntry } from "@/lib/capture-log";
import { gameActions } from "@/lib/game-actions";

import { NotReady } from "./not-ready";
import { reportSave } from "./report-save";

const RECENT_COUNT = 20;
const BASE64_BYTES = 0.75;

const kilobytes = (base64Length: number): string =>
  `${((base64Length * BASE64_BYTES) / 1024).toFixed(1)} KB`;

const timeOf = (at: number): string =>
  new Date(at).toLocaleTimeString(undefined, { hour12: false });

const EntryRow = ({ entry }: { entry: CaptureLogEntry }) => (
  <li className="border-border flex items-baseline gap-2 border-b py-1 last:border-b-0">
    <span className="text-muted-foreground shrink-0 tabular-nums">
      {timeOf(entry.at)}
    </span>
    <span className="min-w-0 flex-1 truncate font-mono" title={entry.pathname}>
      {entry.pathname}
    </span>
    <span className="text-muted-foreground shrink-0 tabular-nums">
      {entry.request === undefined ? "–" : kilobytes(entry.request.length)} /{" "}
      {kilobytes(entry.responseLength)}
    </span>
  </li>
);

const CaptureLogPanel = () => {
  const { clear, entries, exportFile, isRecording, setRecording } =
    useCaptureLog();
  const checkboxId = useId();
  const recent = entries.slice(-RECENT_COUNT).toReversed();

  return (
    <section className="flex flex-col gap-3 text-xs">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">
          While on, every game call (request and response) is kept so it can be
          exported and decoded. Turn it on, play, then export.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          checked={isRecording}
          id={checkboxId}
          onCheckedChange={(checked) => {
            void reportSave(
              setRecording(checked),
              "Could not change the recording."
            );
          }}
        />
        <Label htmlFor={checkboxId}>Record game calls</Label>
        <span className="text-muted-foreground ml-auto tabular-nums">
          {entries.length} recorded
        </span>
      </div>
      <div className="flex gap-2">
        <Button
          disabled={entries.length === 0}
          onClick={exportFile}
          size="sm"
          variant="outline"
        >
          <Download aria-hidden data-icon="inline-start" />
          Export
        </Button>
        {entries.length > 0 && (
          <ConfirmButton
            confirmLabel={`Delete ${entries.length} recorded?`}
            label="Delete the recorded calls"
            onConfirm={() => {
              void reportSave(clear(), "Could not delete the recorded calls.");
            }}
          >
            <Trash2 aria-hidden data-icon="inline-start" />
            Clear
          </ConfirmButton>
        )}
      </div>
      {recent.length > 0 && (
        <ol aria-label="Latest recorded calls">
          {recent.map((entry) => (
            <EntryRow entry={entry} key={`${entry.at}-${entry.pathname}`} />
          ))}
        </ol>
      )}
    </section>
  );
};

/** Debug tools, folded away under the advisor. */
const DebugSection = () => (
  <CollapsibleSection defaultOpen={false} title="Debug: game call recorder">
    <CaptureLogPanel />
  </CollapsibleSection>
);

export const EquipmentTool = () => {
  const equipment = useGameEquipment();
  return equipment.status === "ready" ? (
    <EquipmentAdvisor
      actions={gameActions}
      footer={<DebugSection />}
      snapshots={equipment.value}
    />
  ) : (
    <NotReady
      onRetry={equipment.handleRetry}
      state={equipment}
      title="Could not read your equipment"
    />
  );
};
