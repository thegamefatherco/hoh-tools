import { useNow } from "@hoh-tools/events-ui/use-now";
import { LIMITED_RESOURCES } from "@hoh-tools/gamedata/resources";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@hoh-tools/ui/components/alert";
import { Button } from "@hoh-tools/ui/components/button";
import { Label } from "@hoh-tools/ui/components/label";
import { PageHeader } from "@hoh-tools/ui/components/page-header";
import { Switch } from "@hoh-tools/ui/components/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hoh-tools/ui/components/tabs";
import { BellOff } from "lucide-react";
import { useId, useState } from "react";

import { useGameEvents } from "@/hooks/use-game-events";
import { useStorageItem } from "@/hooks/use-storage-item";
import { definitionsOf, resourceAlertId } from "@/lib/alerts/alert-definitions";
import type { QueueState } from "@/lib/alerts/queue-timers";
import type { EventReminder } from "@/lib/alerts/reminder-schedule";
import { isInSeason } from "@/lib/alerts/resource-checks";
import type { ResourceState } from "@/lib/alerts/resource-state";
import { resolveRule } from "@/lib/alerts/settings";
import type { AlertSettings } from "@/lib/alerts/settings";
import type { SoundLibrary } from "@/lib/alerts/sound-library";
import {
  alertSettingsItem,
  alertSoundsItem,
  eventRemindersItem,
  queueTimersItem,
  resourceStatesItem,
} from "@/lib/alerts/storage";
import { joinLoadables } from "@/lib/loadable";
import type { StoredEvents } from "@/lib/save-events";

import { AlertGroup } from "./alerts/alert-group";
import { updateSettings } from "./alerts/change-settings";
import { CityFilter } from "./alerts/city-filter";
import { DeliverySettings } from "./alerts/delivery-settings";
import { ReminderList } from "./alerts/reminder-list";
import { ResourceTrackers } from "./alerts/resource-trackers";
import type { ServerResources } from "./alerts/resource-trackers";
import { RunningQueues } from "./alerts/running-queues";
import { SoundList } from "./alerts/sound-list";
import { toggled } from "./alerts/toggled";
import { NotReady } from "./not-ready";

/** What each world's tracker lists: what fills up, and what else the player has an alert for. */
const trackedResources = (
  states: Readonly<Record<string, ResourceState>>,
  settings: AlertSettings,
  events: StoredEvents,
  now: number
): ServerResources[] =>
  Object.entries(states).flatMap(([server, state]) => {
    const resources = LIMITED_RESOURCES.filter(
      ({ id, kind }) =>
        state.resources[id] !== undefined &&
        isInSeason(id, events[server]?.events, now) &&
        (kind !== "cap" || resolveRule(settings, resourceAlertId(id)).isOn)
    );
    return resources.length === 0 ? [] : [{ resources, server, state }];
  });

const CITY_ALERTS = definitionsOf("cities");
const EVENT_ALERTS = definitionsOf("events");
const RESOURCE_ALERTS = definitionsOf("resources");
/** Listed before the others: what every player runs out of. */
const MAIN_KINDS: ReadonlySet<string> = new Set(["refill", "storage"]);
const MAIN_RESOURCES = new Set(
  LIMITED_RESOURCES.filter(({ kind }) => MAIN_KINDS.has(kind)).map(({ id }) =>
    resourceAlertId(id)
  )
);
const NO_EVENTS: StoredEvents = {};

const setPaused = (isPaused: boolean): void => {
  void updateSettings((current) => ({ ...current, isPaused }));
};

const PauseSwitch = ({ isPaused }: { isPaused: boolean }) => {
  const id = useId();
  return (
    <>
      <Switch checked={isPaused} id={id} onCheckedChange={setPaused} />
      <Label htmlFor={id}>Pause all alerts</Label>
    </>
  );
};

/** Nobody should wonder for a day why no alert came. */
const PausedNotice = () => (
  <Alert role="status">
    <BellOff aria-hidden />
    <AlertTitle>Alerts are paused</AlertTitle>
    <AlertDescription>
      What comes up until you resume is skipped. Your choices are kept.
    </AlertDescription>
    <AlertAction>
      <Button
        onClick={() => {
          setPaused(false);
        }}
        size="sm"
        variant="outline"
      >
        Resume
      </Button>
    </AlertAction>
  </Alert>
);

interface AlertData {
  queues: Readonly<Record<string, QueueState>>;
  reminders: readonly EventReminder[];
  settings: AlertSettings;
  sounds: SoundLibrary;
  states: Readonly<Record<string, ResourceState>>;
}

/** What the player can hear about. */
const AlertChoices = ({
  reminders,
  settings,
  sounds,
}: Pick<AlertData, "reminders" | "settings" | "sounds">) => {
  const isListed = (id: string): boolean =>
    MAIN_RESOURCES.has(id) || settings.rules[id]?.isOn === true;
  return (
    <>
      <AlertGroup
        definitions={RESOURCE_ALERTS.filter(({ id }) => isListed(id))}
        id="resources"
        label="Resources"
        more={RESOURCE_ALERTS.filter(({ id }) => !isListed(id))}
        settings={settings}
        sounds={sounds}
      />
      <AlertGroup
        definitions={CITY_ALERTS}
        id="cities"
        label="City"
        settings={settings}
        sounds={sounds}
      >
        <CityFilter
          muted={settings.mutedCultures ?? []}
          onChange={(culture, isMuted) => {
            void updateSettings((current) => ({
              ...current,
              mutedCultures: toggled(current.mutedCultures, culture, isMuted),
            }));
          }}
        />
      </AlertGroup>
      <AlertGroup
        definitions={EVENT_ALERTS}
        id="events"
        label="Events"
        settings={settings}
        sounds={sounds}
      >
        <ReminderList reminders={reminders} />
      </AlertGroup>
    </>
  );
};

const Alerts = ({
  data: { queues, reminders, settings, sounds, states },
}: {
  data: AlertData;
}) => {
  const gameEvents = useGameEvents();
  const now = useNow();
  const tracked = trackedResources(
    states,
    settings,
    gameEvents.status === "ready" ? gameEvents.value : NO_EVENTS,
    now
  );
  // Until the game has been read, there is only something to do under "Alerts".
  const [tab, setTab] = useState(() =>
    tracked.length > 0 || Object.keys(queues).length > 0 ? "now" : "alerts"
  );
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
      <PageHeader
        actions={<PauseSwitch isPaused={settings.isPaused} />}
        description="Get a notification when a resource is full, something finishes in your cities or an event comes up, on any world. The game can be closed; the browser has to be running."
        title="Alerts"
      />
      {settings.isPaused && <PausedNotice />}
      <Tabs
        className="gap-4"
        onValueChange={(value: string) => {
          setTab(value);
        }}
        value={tab}
      >
        <TabsList>
          <TabsTrigger value="now">Now</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="delivery">Delivery</TabsTrigger>
        </TabsList>
        <TabsContent className="flex flex-col gap-8" value="now">
          <ResourceTrackers servers={tracked} />
          <RunningQueues servers={queues} />
        </TabsContent>
        <TabsContent className="flex flex-col gap-8" value="alerts">
          <AlertChoices
            reminders={reminders}
            settings={settings}
            sounds={sounds}
          />
        </TabsContent>
        <TabsContent className="flex flex-col gap-8" value="delivery">
          <DeliverySettings settings={settings} />
          <SoundList settings={settings} sounds={sounds} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

/** Notifications for what the player waits for, the same on every world. */
export const AlertsTool = () => {
  const settings = useStorageItem(alertSettingsItem);
  const sounds = useStorageItem(alertSoundsItem);
  const queues = useStorageItem(queueTimersItem);
  const reminders = useStorageItem(eventRemindersItem);
  const states = useStorageItem(resourceStatesItem);
  const data = joinLoadables<AlertData & Record<string, unknown>>({
    queues,
    reminders,
    settings,
    sounds,
    states,
  });
  return data.status === "ready" ? (
    <Alerts data={data.value} />
  ) : (
    <NotReady
      onRetry={() => {
        for (const part of [settings, sounds, queues, reminders, states]) {
          part.handleRetry();
        }
      }}
      state={data}
      title="Could not read your alerts"
    />
  );
};
