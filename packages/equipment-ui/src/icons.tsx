import { attributeById } from "@hoh-tools/equipment/data";
import type { Calc } from "@hoh-tools/equipment/data";
import { itemIconName, statIconName } from "@hoh-tools/equipment/icons";
import type { PantheonNode } from "@hoh-tools/equipment/pantheon";
import { cn } from "@hoh-tools/ui/lib/utils";

import { formatAmount } from "./format.ts";

const FILE_NAME = /\/(?<name>[^/]+)\.webp$/u;

/** Icon URLs by name, per folder, emitted by the app's bundler (no copying into `public/`). */
const byName = (files: Record<string, string>): ReadonlyMap<string, string> =>
  new Map(
    Object.entries(files).map(([file, url]) => [
      file.match(FILE_NAME)?.groups?.name ?? file,
      url,
    ])
  );

// Vite reads glob options statically: they must be written inline in every call.
const STATS = byName(
  import.meta.glob<string>("./assets/stats/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const SETS = byName(
  import.meta.glob<string>("./assets/sets/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const ITEMS = byName(
  import.meta.glob<string>("./assets/items/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const CLASSES = byName(
  import.meta.glob<string>("./assets/classes/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const ELEMENTS = byName(
  import.meta.glob<string>("./assets/elements/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const SLOTS = byName(
  import.meta.glob<string>("./assets/slots/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const RELICS = byName(
  import.meta.glob<string>("./assets/relics/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const PANTHEON = byName(
  import.meta.glob<string>("./assets/pantheon/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);
const MISC = byName(
  import.meta.glob<string>("./assets/misc/*.webp", {
    eager: true,
    import: "default",
    query: "?url",
  })
);

/** Decorative image; renders nothing without a URL. */
const Icon = ({
  className,
  size,
  title,
  url,
}: {
  className?: string;
  size: number;
  title?: string;
  url: string | undefined;
}) =>
  url === undefined ? null : (
    <img
      alt=""
      className={cn("shrink-0 object-contain", className)}
      height={size}
      loading="lazy"
      src={url}
      title={title}
      width={size}
    />
  );

/** A one-colour glyph: the image is used as a mask over the current text colour. */
const Glyph = ({
  className,
  size,
  title,
  url,
}: {
  className?: string;
  size: number;
  title?: string;
  url: string | undefined;
}) =>
  url === undefined ? null : (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 bg-current", className)}
      style={{
        height: size,
        maskImage: `url("${url}")`,
        maskPosition: "center",
        maskRepeat: "no-repeat",
        maskSize: "contain",
        width: size,
      }}
      title={title}
    />
  );

interface IconProps {
  className?: string;
  size?: number;
  title?: string;
}

const DEFAULT_SIZE = 16;

export const StatIcon = ({
  calc,
  stat,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { calc: Calc; stat: string }) => (
  <Icon size={size} url={STATS.get(statIconName(stat, calc))} {...props} />
);

/** The icon of the stat an attribute boosts. */
export const AttributeIcon = ({
  attr,
  ...props
}: IconProps & { attr: string }) => {
  const attribute = attributeById(attr);
  return attribute === undefined ? null : (
    <StatIcon calc={attribute.calc} stat={attribute.stat} {...props} />
  );
};

export const SetIcon = ({
  set,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { set: string }) => (
  <Icon size={size} url={SETS.get(set)} {...props} />
);

export const ItemIcon = ({
  set,
  slot,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { set: string; slot: string }) => (
  <Icon size={size} url={ITEMS.get(itemIconName(set, slot))} {...props} />
);

/** A class glyph, in the current text colour (the game's glyphs are plain white). */
export const ClassIcon = ({
  classId,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { classId: string }) => (
  <Glyph size={size} url={CLASSES.get(classId)} {...props} />
);

export const ElementIcon = ({
  color,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { color: string }) => (
  <Icon size={size} url={ELEMENTS.get(color)} {...props} />
);

/** A slot glyph, in the current text colour (the game's glyphs are plain white). */
export const SlotIcon = ({
  slot,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { slot: string }) => (
  <Glyph size={size} url={SLOTS.get(slot)} {...props} />
);

export const EmbersIcon = ({ size = DEFAULT_SIZE, ...props }: IconProps) => (
  <Icon size={size} url={MISC.get("embers")} {...props} />
);

export const RelicIcon = ({
  relic,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { relic: string }) => (
  <Icon size={size} url={RELICS.get(relic)} {...props} />
);

/** A Pantheon node's own artwork, or the icon of the stat it boosts. */
export const PantheonIcon = ({
  node,
  size = DEFAULT_SIZE,
  ...props
}: IconProps & { node: PantheonNode }) => {
  const [boost] = node.boosts;
  if (node.icon !== null) {
    return <Icon size={size} url={PANTHEON.get(node.icon)} {...props} />;
  }
  return boost === undefined ? null : (
    <StatIcon calc={boost.calc} size={size} stat={boost.stat} {...props} />
  );
};

const EMBERS_ICON_SIZE = 14;
const RESOURCE_ICON_SIZE = 16;

/** An ember amount next to the game's ember icon. */
export const Embers = ({ embers }: { embers: number }) => (
  <span className="inline-flex items-center gap-0.5 tabular-nums">
    <EmbersIcon size={EMBERS_ICON_SIZE} />
    {formatAmount(embers)}
    <span className="sr-only"> embers</span>
  </span>
);

/** An amount of Relic Dust or orichalcum next to its icon and name. */
export const ResourceAmount = ({
  amount,
  name,
  resource,
}: {
  amount: number;
  name: string;
  /** Resource id, as its icon is called: "orichalcum_shard". */
  resource: string;
}) => (
  <span className="inline-flex items-center gap-1 tabular-nums">
    <Icon size={RESOURCE_ICON_SIZE} url={MISC.get(resource)} />
    {formatAmount(amount)} {name}
  </span>
);
