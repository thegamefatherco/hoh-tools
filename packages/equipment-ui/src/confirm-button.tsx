import { Button } from "@hoh-tools/ui/components/button";
import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

/** A delete button that asks once: the second press acts, leaving it takes the question back. */
export const ConfirmButton = ({
  children,
  confirmLabel = "Delete?",
  label,
  onConfirm,
}: {
  /** An icon and a word, for a button that isn't a bare bin. */
  children?: ReactNode;
  confirmLabel?: string;
  /** What it deletes: "Delete Boss killer". */
  label: string;
  onConfirm: () => void;
}) => {
  const [confirming, setConfirming] = useState(false);
  const isBare = children === undefined && !confirming;
  return (
    <Button
      aria-label={confirming ? `${label}: press again to confirm` : label}
      onBlur={() => {
        setConfirming(false);
      }}
      onClick={() => {
        if (confirming) {
          onConfirm();
        }
        setConfirming(!confirming);
      }}
      onPointerLeave={(event) => {
        // Some browsers don't focus a clicked button, so there is no blur to wait for.
        if (event.pointerType === "mouse") {
          setConfirming(false);
        }
      }}
      size={isBare ? "icon-sm" : "sm"}
      title={label}
      variant={confirming ? "destructive" : "ghost"}
    >
      {confirming ? confirmLabel : (children ?? <Trash2 aria-hidden />)}
    </Button>
  );
};
