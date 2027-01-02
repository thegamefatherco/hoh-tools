import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import { ServerSelect } from "@hoh-tools/ui/components/server-select";
import type { ReactNode } from "react";

import { timeAgo } from "./format.ts";

/** When each server's equipment changed last. */
export const readTimes = (
  snapshots: Readonly<Record<string, EquipmentSnapshot>>
): Record<string, number> =>
  Object.fromEntries(
    Object.entries(snapshots).map(([server, { updatedAt }]) => [
      server,
      updatedAt,
    ])
  );

/** Which server is shown, what was read from it and when. */
export const ServerStatus = ({
  children,
  disabled,
  onChange,
  server,
  servers,
  updatedAt,
}: {
  /** What was read: "534 items · 80 heroes". */
  children: ReactNode;
  disabled?: boolean;
  onChange: (server: string) => void;
  server: string | null;
  servers: readonly string[];
  updatedAt: number;
}) => (
  <>
    {server !== null && (
      <ServerSelect
        disabled={disabled}
        onChange={onChange}
        server={server}
        servers={servers}
      />
    )}
    <span className="tabular-nums">{children}</span>
    <span className="text-muted-foreground">Updated {timeAgo(updatedAt)}</span>
  </>
);
