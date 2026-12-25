/** The events of the captured startup in packages/gamedata/startup, for tests. */
import path from "node:path";

import type {
  GameEvent,
  GameEventState,
} from "@hoh-tools/gamedata/proto/game-events";

interface RawEvent {
  definition: {
    components: { "@type": string; dto_type_url?: string }[];
  };
  definition_id: string;
  end: string;
  id: string;
  start: string;
  state?: string;
}

const SAMPLE = path.join(
  import.meta.dirname,
  "../../gamedata/startup/InGameEventPush.json"
);

const typeName = (url: string): string => url.slice(url.lastIndexOf("/") + 1);

export const loadSampleEvents = async (): Promise<GameEvent[]> => {
  const pushes = (await Bun.file(SAMPLE).json()) as { events: RawEvent[] }[];
  return pushes
    .flatMap((push) => push.events)
    .map((event) => ({
      components: [
        ...new Set(
          event.definition.components.map((component) =>
            typeName(component.dto_type_url ?? component["@type"])
          )
        ),
      ],
      definitionId: event.definition_id.replace("event.", ""),
      endsAt: Date.parse(event.end),
      id: event.id,
      startsAt: Date.parse(event.start),
      state: (event.state ?? "BLOCKED").toLowerCase() as GameEventState,
    }));
};
