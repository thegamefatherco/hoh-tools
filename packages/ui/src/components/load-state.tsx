import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { Skeleton } from "@hoh-tools/ui/components/skeleton";
import { RotateCw, TriangleAlert } from "lucide-react";

/** Takes a page's place while it loads. It fades in late: most loads are over before that. */
export const LoadingState = ({ label = "Loading…" }: { label?: string }) => (
  <div
    className="animate-in fade-in fill-mode-backwards flex flex-col gap-3 p-4 delay-200"
    role="status"
  >
    <span className="sr-only">{label}</span>
    <Skeleton className="h-7 w-48 max-w-full" />
    <Skeleton className="h-8 w-full" />
    <Skeleton className="h-40 w-full" />
  </div>
);

/** Says that something saved could not be read, which is not the same as there being nothing. */
export const LoadError = ({
  onRetry,
  title,
}: {
  onRetry: () => void;
  /** What could not be read: "Could not read your equipment". */
  title: string;
}) => (
  <Alert variant="destructive">
    <TriangleAlert aria-hidden />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription className="flex flex-col items-start gap-2">
      <p>
        Nothing was deleted: the browser&apos;s storage didn&apos;t answer. If
        it keeps failing, restart the browser.
      </p>
      <Button onClick={onRetry} size="sm" variant="outline">
        <RotateCw aria-hidden data-icon="inline-start" />
        Try again
      </Button>
    </AlertDescription>
  </Alert>
);
