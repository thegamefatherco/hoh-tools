/** The extension's tools, in the order of its menu, for the home page. */
export const TOOLS = [
  {
    description: "The best placement for every turn, and the chance to clear.",
    guide: "/docs/treasure-hunt/negotiation",
    name: "Negotiation solver",
  },
  {
    description:
      "Place your buildings where culture boosts what you care about.",
    guide: "/docs/city/layout-optimizer",
    name: "City layout optimizer",
  },
  {
    description: "Sort your equipment and find each hero's best builds.",
    guide: "/docs/equipment/advisor",
    name: "Equipment advisor",
  },
  {
    description: "Find and gear the best team for one battle.",
    guide: "/docs/equipment/team-optimizer",
    name: "Team optimizer",
  },
  {
    description: "Write and share your own builds and guides for any hero.",
    guide: "/docs/equipment/builds",
    name: "Builds",
  },
  {
    description: "A team for every Treasure Hunt battle, around Exhaustion.",
    guide: "/docs/treasure-hunt/team-planner",
    name: "Treasure Hunt planner",
  },
  {
    description: "Replays and statistics of the battles you fight.",
    guide: "/docs/battles/battle-log",
    name: "Battle log",
  },
  {
    description: "Every running and upcoming event on a timeline.",
    guide: "/docs/events/calendar",
    name: "Event calendar",
  },
  {
    description:
      "Notifications when resources are full and productions finish.",
    guide: "/docs/alerts/queue-alerts",
    name: "Alerts",
  },
] as const;
