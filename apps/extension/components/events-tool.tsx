import { EventCalendar } from "@hoh-tools/events-ui/event-calendar";

import { useGameEvents } from "@/hooks/use-game-events";

export const EventsTool = () => <EventCalendar lists={useGameEvents()} />;
