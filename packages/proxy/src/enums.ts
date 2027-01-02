/** Tags the page messages the injected script posts, so the content script ignores others. */
export enum ProxyEventSource {
  HOH_TOOLS = "hoh-tools",
  /** A game action the content script asks the injected script to send. */
  HOH_TOOLS_ACTION = "hoh-tools:action",
  /** What became of an action. */
  HOH_TOOLS_ACTION_RESULT = "hoh-tools:action-result",
}

/** What became of a game action. */
export enum ActionStatus {
  /** The game refused it, or it could not be sent. */
  FAILED = "failed",
  /** Nothing was sent: this page isn't playing on that server. */
  NO_SESSION = "no-session",
  OK = "ok",
  /** Sent, but nothing came back in time: it may or may not have happened. */
  TIMEOUT = "timeout",
}

/** What a watched response is. */
export enum ProxyEvent {
  /** Any other game call (`/game/*`): equipment actions, battles, batches… */
  GAME = "game",
  STARTUP = "startup",
  /** `/game/wakeup`: the game resuming, which can resend cities, heroes and events. */
  WAKEUP = "wakeup",
}

/** Keys in the extension's `browser.storage.local`. */
export enum StorageKey {
  /** Alerts that come later, and the latest shown: `AlertQueue`. */
  ALERT_QUEUE = "alert-queue",
  /** What to alert about, and how: `AlertSettings`. Only the Alerts tool writes it. */
  ALERT_SETTINGS = "alert-settings",
  /** The player's own alert sounds: `Record<id, AlertSound>`. */
  ALERT_SOUNDS = "alert-sounds",
  /** Cities read from the game: `Record<cityId, StoredGameCity>`. */
  CITY_SNAPSHOTS = "city-snapshots",
  /** Recorded game calls, for working out what the game sends: `CaptureLogEntry[]`. */
  CAPTURE_LOG = "capture-log",
  /** Whether game calls are being recorded: `boolean`. */
  CAPTURE_LOG_ENABLED = "capture-log-enabled",
  /** Equipment and heroes read from the game: `Record<server, EquipmentSnapshot>`. */
  EQUIPMENT_SNAPSHOTS = "equipment-snapshots",
  /** The events the player wants to be reminded of: `EventReminder[]`. */
  EVENT_REMINDERS = "event-reminders",
  /** Reminders that were sent: `SentReminders`. Only the background writes it. */
  EVENT_REMINDERS_SENT = "event-reminders-sent",
  /** In-game events read from the game: `Record<server, StoredEventList>`. */
  GAME_EVENTS = "game-events",
  /** What is being built and produced: `Record<server, QueueState>`. Only the background writes it. */
  QUEUE_TIMERS = "queue-timers",
  /** Resources with a limit: `Record<server, ResourceState>`. Only the background writes it. */
  RESOURCE_STATES = "resource-states",
  /** Which resource alerts were sent: `Record<server, WatchedResources>`. */
  RESOURCE_WATCH = "resource-watch",
  /** Treasure Hunt progress read from the game: `Record<server, StoredHunt[]>`. */
  HUNT_PROGRESS = "hunt-progress",
  /** The latest negotiation game read from the game: `StoredNegotiation`. */
  NEGOTIATION_GAME = "negotiation-game",
}
