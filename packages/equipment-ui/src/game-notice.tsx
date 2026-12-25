import { Button } from "@hoh-tools/ui/components/button";
import { RotateCw } from "lucide-react";

/** The game tab doesn't hear about actions sent from here until it reloads. */
export const GameNotice = ({ onReload }: { onReload: () => void }) => (
  <div
    className="border-border bg-muted/50 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border p-3"
    role="status"
  >
    <p className="min-w-0 flex-1 basis-64">
      The open game tab doesn&apos;t show these changes yet. Reload it before
      you change equipment there.
    </p>
    <Button onClick={onReload} size="sm" variant="outline">
      <RotateCw aria-hidden data-icon="inline-start" />
      Reload game
    </Button>
  </div>
);
