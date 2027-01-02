import type { PortalPromotion } from "@hoh-tools/gamedata/proto/event-details";
import type { Portal } from "@hoh-tools/gamedata/rewards";

import { guaranteeText } from "./portal-model.ts";
import type { PortalChanges } from "./portal-model.ts";
import { resourceName, rewardsText } from "./reward-text.ts";
import type { RewardContext } from "./reward-text.ts";

const MANY = 2;

const Promotion = ({
  context,
  promotion,
}: {
  context: RewardContext;
  promotion: PortalPromotion;
}) => {
  const { featured, multiplier, starMultipliers } = promotion;
  const guarantee = guaranteeText(promotion);
  const names = rewardsText(featured, context);
  return (
    <li className="border-border grid border-t py-1">
      {names !== "" && (
        <span className="flex flex-wrap justify-between gap-x-3">
          <span className="font-medium">{names}</span>
          {multiplier > 1 && (
            <span className="tabular-nums">x{multiplier} chance</span>
          )}
        </span>
      )}
      {starMultipliers.map(([stars, value]) => (
        <span className="flex justify-between gap-x-3" key={stars}>
          <span className="font-medium">All {stars}-star drops</span>
          <span className="tabular-nums">x{value} chance</span>
        </span>
      ))}
      {guarantee !== null && (
        <span className="text-muted-foreground">{guarantee}</span>
      )}
    </li>
  );
};

const PortalOdds = ({
  isPromoted,
  portal: { cost, name, odds, pity },
}: {
  isPromoted: boolean;
  portal: Portal;
}) => (
  <div className="grid gap-1">
    <p>
      <span className="font-medium">{name}</span>{" "}
      <span className="text-muted-foreground">
        for {resourceName(cost, MANY)}
      </span>
    </p>
    <dl className="grid grid-cols-4 gap-x-3">
      {odds.map(([stars, percent]) => (
        <div key={stars}>
          <dt className="text-muted-foreground">{stars}-star</dt>
          <dd className="tabular-nums">{Number(percent.toFixed(2))}%</dd>
        </div>
      ))}
    </dl>
    <p className="text-muted-foreground">
      {pity === null
        ? "This portal has no pity mechanic."
        : `A 5-star is guaranteed at least every ${pity} pulls.`}
      {isPromoted && " These are the portal's usual chances."}
    </p>
  </div>
);

/** Who is featured, how likely they are, and what a pull is worth during an event. */
export const EventPortal = ({
  changes: { description, isPending, portals, promotions, pullPoints },
  context,
}: {
  changes: PortalChanges;
  context: RewardContext;
}) => (
  <section aria-label="Portals" className="grid gap-2">
    {promotions.length > 0 && (
      <div>
        <h3 className="pb-1 text-sm font-medium">Featured in the portal</h3>
        <ul>
          {promotions.map((promotion) => (
            <Promotion
              context={context}
              key={promotion.id}
              promotion={promotion}
            />
          ))}
        </ul>
        {description !== null && <p className="py-1">{description}</p>}
        {isPending && (
          <p className="text-muted-foreground">
            The game tells the exact chances once the event has started. Reload
            it then to see them here.
          </p>
        )}
      </div>
    )}
    {portals.map((portal) => (
      <PortalOdds
        isPromoted={promotions.length > 0}
        key={`${portal.name}|${portal.cost}`}
        portal={portal}
      />
    ))}
    {pullPoints.length > 0 && (
      <div>
        <h3 className="pb-1 text-sm font-medium">Points for one pull</h3>
        <ul>
          {pullPoints.map(({ names, points }) => (
            <li
              className="border-border flex justify-between gap-x-3 border-t py-1"
              key={names.join(",")}
            >
              <span>{names.join(", ")}</span>
              <span className="shrink-0 tabular-nums">{points}</span>
            </li>
          ))}
        </ul>
      </div>
    )}
  </section>
);
