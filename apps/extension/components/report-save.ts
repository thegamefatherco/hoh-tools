import { toast } from "@hoh-tools/ui/components/sonner";

import { createSaveReporter } from "@/lib/save-report";

/** Shows a toast when a change was not saved. Resolves to whether it was. */
export const reportSave = createSaveReporter((failure) => {
  // By its text, so that a slider doesn't pile up the same message.
  toast.error(failure, {
    description: "The browser's storage is full or blocked. Try again.",
    id: failure,
  });
});
