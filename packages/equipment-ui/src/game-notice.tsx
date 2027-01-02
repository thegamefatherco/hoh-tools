import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { RotateCw } from "lucide-react";

/** The game tab doesn't hear about actions sent from here until it reloads. */
export const GameNotice = ({ onReload }: { onReload: () => void }) => (
  <Alert className="has-data-[slot=alert-action]:pr-32" role="status">
    <AlertTitle>
      The open game tab doesn&apos;t show these changes yet
    </AlertTitle>
    <AlertDescription>
      Reload it before you change equipment there.
    </AlertDescription>
    <AlertAction>
      <Button onClick={onReload} size="sm" variant="outline">
        <RotateCw aria-hidden data-icon="inline-start" />
        Reload game
      </Button>
    </AlertAction>
  </Alert>
);
