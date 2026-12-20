import { cn } from "@hoh-tools/ui/lib/utils";

const FILE_NAME = /\/(?<name>[^/]+)\.webp$/u;

/** Icon URLs by name, emitted by the app's bundler (no copying into `public/`). */
const ICONS: ReadonlyMap<string, string> = new Map(
  Object.entries(
    // Vite reads glob options statically: they must be written inline.
    import.meta.glob<string>("./assets/*.webp", {
      eager: true,
      import: "default",
      query: "?url",
    })
  ).map(([file, url]) => [file.match(FILE_NAME)?.groups?.name ?? file, url])
);

/** An event's icon on a dark disc, since several of the game's icons are nearly white. */
export const EventIcon = ({
  className,
  name,
}: {
  className?: string;
  name: string;
}) => (
  <span
    className={cn(
      "grid size-6 shrink-0 place-items-center rounded-full bg-neutral-700",
      className
    )}
  >
    <img
      alt=""
      className="size-5/6 object-contain"
      decoding="async"
      src={ICONS.get(name)}
    />
  </span>
);
