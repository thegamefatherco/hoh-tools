/**
 * Takes the guides' screenshots from the built extension, filled with the data in ./seed.ts.
 *
 * Usage: bun run --cwd ../extension build && bun run screenshots [name…]
 *   Names pick shots by the start of their path, for example `equipment/ events/calendar`.
 *   The first run may need `bunx playwright install chromium`.
 * Output: src/assets/guides/<section>/<name>.webp
 *
 * Nothing reaches the game: no game tab is open, and no shot confirms a sale or equips gear.
 */
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium } from "playwright";
import type { BrowserContext, Locator, Page } from "playwright";
import sharp from "sharp";

import {
  BATTLE_MESSAGES,
  gameData,
  IMAGES_DIR,
  SAMPLE_BUILDS,
} from "./seed.ts";

const EXTENSION = path.join(
  import.meta.dirname,
  "../../../extension/.output/chrome-mv3"
);
const WIDE = { height: 820, width: 1240 };
const PANEL = { height: 860, width: 430 };
const PIXEL_RATIO = 2;
const QUALITY = 88;
/** Tools drawn at the same time; more would make the city search and the solver compete. */
const PARALLEL_TOOLS = 2;
const ACTION_TIMEOUT = 6000;
const SEARCH_TIMEOUT = 30_000;
const IMAGE_TIMEOUT = 2000;
const SETTLE_TIME = 350;
const MARGIN = 12;
/** Room for what the tools keep above their panels. */
const HEADER_SPACE = 320;
const MAX_HEIGHT = 1100;

type Save = (name: string, target?: Locator) => Promise<void>;

interface Tool {
  /** Shots it takes, to leave out the tools a run doesn't ask for. */
  names: readonly string[];
  shoot: (page: Page, save: Save) => Promise<void>;
  /** The tool's id in the extension's address. */
  tool: string;
  view: "panel" | "wide";
}

const button = (page: Page, name: RegExp | string): Locator =>
  page.getByRole("button", { exact: typeof name === "string", name });

/** A view of a tool, such as "Inventory" in the Equipment advisor. */
const tab = (page: Page, name: string): Locator =>
  page.getByRole("tab", { exact: true, name });

const pick = async (
  page: Page,
  label: string,
  search: string,
  option: RegExp | string
): Promise<void> => {
  const input = page.getByLabel(label, { exact: true });
  await input.click();
  await input.fill(search);
  await page.getByRole("option", { name: option }).first().click();
};

const toTop = async (target: Locator): Promise<void> => {
  await target.evaluate((element) => {
    element.scrollIntoView({ behavior: "instant", block: "start" });
  });
};

const SLOTS = [0, 1, 2, 3, 4] as const;

/**
 * Marks a turn's colours the way the game would, for a made-up answer: the first two characters
 * want each other's item, the third wants its own, and the others one that wasn't offered.
 */
const markColours = async (page: Page): Promise<void> => {
  const offered = await Promise.all(
    SLOTS.map(async (slot) => {
      const text = await page
        .getByLabel(`Item placed in slot ${slot + 1}`)
        .textContent();
      return text?.trim().charAt(0) ?? "";
    })
  );
  const unused = [..."ABCDEFGHIJ"].find((letter) => !offered.includes(letter));
  const wanted = [offered[1], offered[0], offered[2], unused, unused];
  const isGreen = (slot: number): boolean => offered[slot] === wanted[slot];
  for (const slot of SLOTS) {
    const isWantedElsewhere = SLOTS.some(
      (other) => !isGreen(other) && wanted[other] === offered[slot]
    );
    const missed = isWantedElsewhere ? "Orange" : "Red";
    // One click at a time, as a player would.
    await page
      .getByRole("group", { name: `Feedback for slot ${slot + 1}` })
      .getByRole("button", { name: isGreen(slot) ? "Green" : missed })
      .click();
  }
};

/** Buildings taken off the map for the picture of the inventory. */
const STASHED = [/Farm/u, /Home/u, /Barracks/u] as const;

const TOOLS: readonly Tool[] = [
  {
    names: ["getting-started/panel", "getting-started/tool-menu"],
    shoot: async (page, save) => {
      await page.getByRole("table").waitFor();
      await save("getting-started/panel");
      await button(page, "Equipment advisor").click();
      await page.getByRole("menuitemradio").first().waitFor();
      await save("getting-started/tool-menu");
    },
    tool: "equipment",
    view: "panel",
  },
  {
    names: [
      "treasure-hunt/negotiation-setup",
      "treasure-hunt/negotiation-turn",
      "treasure-hunt/negotiation-colours",
      "treasure-hunt/negotiation-deductions",
    ],
    shoot: async (page, save) => {
      const ready = page.getByText("Mark a colour on every slot to submit.");
      await pick(page, "Your age", "byz", /Byzantine/u);
      // The last ones are the hardest, with the most items.
      for (const label of ["Difficulty", "Negotiation"]) {
        const input = page.getByLabel(label, { exact: true });
        await input.click();
        await page.getByRole("option").last().click();
      }
      await ready.waitFor({ timeout: SEARCH_TIMEOUT });
      const cards = page.locator('[data-slot="card"]');
      await save("treasure-hunt/negotiation-setup", cards.nth(0));
      await save("treasure-hunt/negotiation-turn", cards.nth(1));
      await markColours(page);
      await save("treasure-hunt/negotiation-colours", cards.nth(1));
      await button(page, "Submit result").click();
      await page.getByText("Turn 2 of 3").waitFor();
      await ready.waitFor({ timeout: SEARCH_TIMEOUT });
      await save("treasure-hunt/negotiation-deductions", cards.nth(2));
    },
    tool: "negotiation",
    view: "wide",
  },
  {
    names: ["treasure-hunt/planner-setup", "treasure-hunt/planner-plan"],
    shoot: async (page, save) => {
      await save(
        "treasure-hunt/planner-setup",
        page.getByRole("region", { name: "Plan" })
      );
      await button(page, "Plan teams").click();
      await page
        .getByText("The best plan found.")
        .waitFor({ timeout: SEARCH_TIMEOUT });
      await save("treasure-hunt/planner-plan");
    },
    tool: "treasure-hunt",
    view: "wide",
  },
  {
    names: [
      "equipment/heroes",
      "equipment/hero-builds",
      "equipment/hero-battle",
      "equipment/stat-priorities",
      "equipment/equip-dialog",
      "equipment/inventory",
      "equipment/sell-candidates",
      "equipment/sell-dialog",
      "equipment/worth-levelling",
    ],
    shoot: async (page, save) => {
      const rows = page
        .getByRole("table", { name: "Heroes" })
        .locator("tbody")
        .getByRole("button");
      await rows.first().waitFor();
      await save("equipment/heroes");

      await rows.first().click();
      await page.getByRole("region", { name: "Build 1" }).waitFor();
      await save("equipment/hero-builds");
      await page
        .getByRole("region", { name: "Build 1" })
        .getByRole("button", { name: "Equip" })
        .click();
      await save("equipment/equip-dialog", page.getByRole("dialog"));
      await button(page, "Cancel").click();
      const optimize = page.getByRole("region", { name: "Optimize" });
      await pick(page, "Optimize for", "troy 3", /Stage 3/u);
      await button(page, "Encounter tuning").click();
      await save("equipment/hero-battle", optimize);
      await button(page, "Encounter tuning").click();
      const priorities = button(page, /^Stat priorities/u);
      await priorities.click();
      await save("equipment/stat-priorities", priorities.locator(".."));

      await tab(page, "Inventory").click();
      await button(page, /^Stats of/u)
        .first()
        .click();
      await page.getByRole("article").first().waitFor();
      await save("equipment/inventory");

      await tab(page, "Sell candidates").click();
      const boxes = page.getByRole("checkbox", { name: /to sell$/u });
      for (const index of [0, 1, 2, 3]) {
        await boxes.nth(index).click();
      }
      await save("equipment/sell-candidates");
      await button(page, "Sell…").click();
      await save("equipment/sell-dialog", page.getByRole("dialog"));
      await button(page, "Cancel").click();

      await tab(page, "Worth levelling").click();
      await page.getByRole("table", { name: "Worth levelling" }).waitFor();
      await save("equipment/worth-levelling");
    },
    tool: "equipment",
    view: "wide",
  },
  {
    names: [
      "equipment/builds-list",
      "equipment/builds-read",
      "equipment/builds-loadout",
      "equipment/builds-pantheon",
    ],
    shoot: async (page, save) => {
      await page.getByLabel("File of builds").setInputFiles({
        buffer: Buffer.from(SAMPLE_BUILDS),
        mimeType: "application/json",
        name: "builds.json",
      });
      await page.getByText("Imported 3 builds.").waitFor();
      await save("equipment/builds-list");
      await button(page, /^Boss killer/u).click();
      await save("equipment/builds-read");
      await tab(page, "Edit").click();
      await save(
        "equipment/builds-loadout",
        page.getByRole("region", { name: "Loadouts" })
      );
      await save(
        "equipment/builds-pantheon",
        page.getByRole("region", { name: "Pantheon" })
      );
    },
    tool: "builds",
    view: "wide",
  },
  {
    names: [
      "equipment/battle-search",
      "equipment/team-battle",
      "equipment/team-finder",
      "equipment/team-slots",
      "equipment/team-results",
    ],
    shoot: async (page, save) => {
      const battle = page.getByLabel("Battle", { exact: true });
      await battle.click();
      await battle.fill("troy");
      await page.getByRole("option").first().waitFor();
      await save("equipment/battle-search");
      await page.getByRole("option").nth(2).click();
      await save(
        "equipment/team-battle",
        page.getByRole("region", { name: "Encounter" })
      );
      await button(page, "Find best team").click();
      const use = button(page, "Use team 1");
      await use.waitFor({ timeout: SEARCH_TIMEOUT });
      await save(
        "equipment/team-finder",
        page.getByRole("region", { name: "Team finder" })
      );
      await use.click();
      const lanes = page.getByRole("region", { name: /^(?:Heroes|Lane 1)$/u });
      await save("equipment/team-slots", lanes.first());
      const fit = page.getByText(/^Team fit/u);
      await fit.waitFor();
      await toTop(fit);
      await save("equipment/team-results");
    },
    tool: "team",
    view: "wide",
  },
  {
    names: [
      "city/overview",
      "city/expansions",
      "city/buildings",
      "city/objective",
      "city/edit-mode",
      "city/isometric",
      "city/presets",
    ],
    shoot: async (page, save) => {
      // A panel folds with the button in its heading.
      const panel = (title: string): Locator =>
        page
          .locator("aside")
          .getByRole("button", { name: new RegExp(`^${title}`, "u") })
          .first()
          .locator("../..");
      const optimize = button(page, "Optimize");
      await optimize.click();
      await button(page, "Stop").isEnabled();
      await page
        .getByText(/^Searching/u)
        .waitFor({ state: "hidden", timeout: SEARCH_TIMEOUT });
      await toTop(panel("Expansions"));
      await save("city/overview");
      for (const [name, title] of [
        ["expansions", "Expansions"],
        ["buildings", "Buildings"],
        ["objective", "Objective"],
      ] as const) {
        await save(`city/${name}`, panel(title));
      }
      await button(page, /^Edit layout/u).click();
      const map = page.getByRole("region", { exact: true, name: "Layout" });
      for (const name of STASHED) {
        await map.getByRole("button", { name }).first().click();
        await page.keyboard.press("s");
      }
      await save("city/edit-mode", map);
      for (const _ of STASHED) {
        await button(page, /^Undo/u).click();
      }
      await button(page, /^Done editing/u).click();
      await page.getByText("Isometric view").click();
      await save("city/isometric", map);
      await button(page, "Presets").click();
      await page.getByLabel(/^Save .* as$/u).fill("Before the new expansion");
      await button(page, "Save").click();
      await save("city/presets", page.getByRole("dialog"));
    },
    tool: "city-layout",
    view: "wide",
  },
  {
    names: ["events/calendar", "events/details"],
    shoot: async (page, save) => {
      await page.getByLabel("Find an event").waitFor();
      await save("events/calendar");
      const search = page.getByLabel("Find an event");
      await search.click();
      await search.fill("arena");
      await page.getByRole("option").first().click();
      await save("events/details");
    },
    tool: "events",
    view: "wide",
  },
  {
    names: ["alerts/resources", "alerts/customize"],
    shoot: async (page, save) => {
      await page.getByRole("heading", { name: "Current resources" }).waitFor();
      const section = (name: string): Locator =>
        page.getByRole("region", { name });
      await save("alerts/resources", section("Current resources"));
      await tab(page, "Alerts").click();
      const alerts = section("Resources").first();
      await alerts.getByRole("switch", { name: "Stamina" }).click();
      await button(page, "Customize: Stamina").click();
      await page.getByLabel("When").selectOption("amount");
      await save(
        "alerts/customize",
        alerts.getByRole("listitem").filter({ hasText: "Test this alert" })
      );
    },
    tool: "alerts",
    view: "wide",
  },
  {
    names: ["battles/list", "battles/recap"],
    shoot: async (page, save) => {
      await page.getByText("No battles yet").waitFor();
      await page.evaluate(async (messages) => {
        // The extension's own global, as its content script uses it.
        const { chrome } = globalThis as unknown as {
          chrome: {
            runtime: { sendMessage: (message: object) => Promise<unknown> };
          };
        };
        for (const message of messages) {
          // Nobody answers, which the browser reports as an error.
          // oxlint-disable-next-line no-await-in-loop
          await chrome.runtime.sendMessage(message).catch(() => null);
        }
      }, BATTLE_MESSAGES);
      await page
        .getByRole("table", { name: "Battles" })
        .getByRole("button", { name: /^Arena/u })
        .first()
        .waitFor();
      await save("battles/list");
      await button(page, /Treasure Hunt .* 20/u).click();
      await page.getByText("What you did").waitFor();
      await save("battles/recap");
    },
    tool: "battle-log",
    view: "wide",
  },
];

/** Waits until nothing on the page moves or loads. */
const settle = async (page: Page): Promise<void> => {
  // Away from anything that shows a tooltip.
  await page.mouse.move(0, 0);
  await page.evaluate(async (limit) => {
    await document.fonts.ready;
    const decoded = [...document.images].map((image) =>
      image.decode().catch(() => {
        // A broken image shows in the screenshot; it must not stop the run.
      })
    );
    // Images below the fold may load lazily, so never.
    const timeout = new Promise((resolve) => {
      setTimeout(resolve, limit);
    });
    await Promise.race([Promise.all(decoded), timeout]);
  }, IMAGE_TIMEOUT);
  await page.waitForTimeout(SETTLE_TIME);
};

/** The part of an element that its scrolling parents and the window let through. */
const visibleBox = (
  target: Locator,
  margin: number
): Promise<{ height: number; width: number; x: number; y: number }> =>
  target.evaluate((element, space) => {
    const box = element.getBoundingClientRect();
    let left = Math.max(0, box.left - space);
    let top = Math.max(0, box.top - space);
    let right = Math.min(innerWidth, box.right + space);
    let bottom = Math.min(innerHeight, box.bottom + space);
    let parent = element.parentElement;
    while (parent !== null) {
      if (parent.dataset.slot === "scroll-area-viewport") {
        const frame = parent.getBoundingClientRect();
        left = Math.max(left, frame.left);
        top = Math.max(top, frame.top);
        right = Math.min(right, frame.right);
        bottom = Math.min(bottom, frame.bottom);
      }
      parent = parent.parentElement;
    }
    return { height: bottom - top, width: right - left, x: left, y: top };
  }, margin);

/** A picture of one element, in a window made tall enough for it. */
const shootElement = async (page: Page, target: Locator): Promise<Buffer> => {
  const size = page.viewportSize();
  const box = await target.boundingBox();
  if (box === null || size === null) {
    throw new Error("Nothing to take a picture of");
  }
  const height = Math.min(MAX_HEIGHT, Math.ceil(box.height) + HEADER_SPACE);
  await page.setViewportSize({
    ...size,
    height: Math.max(size.height, height),
  });
  const isDialog = (await target.getAttribute("role")) === "dialog";
  if (!isDialog) {
    await toTop(target);
  }
  await settle(page);
  const clip = await visibleBox(target, isDialog ? 0 : MARGIN);
  const png = await page.screenshot({ animations: "disabled", clip });
  await page.setViewportSize(size);
  return png;
};

const saver =
  (page: Page): Save =>
  async (name, target) => {
    await settle(page);
    const png =
      target === undefined
        ? await page.screenshot({ animations: "disabled" })
        : await shootElement(page, target);
    const file = path.join(IMAGES_DIR, `${name}.webp`);
    await mkdir(path.dirname(file), { recursive: true });
    const { height, size, width } = await sharp(png)
      .webp({ quality: QUALITY })
      .toFile(file);
    process.stdout.write(
      `${name}: ${width}×${height}, ${Math.round(size / 1024)} KB\n`
    );
  };

const shootTool = async (
  context: BrowserContext,
  root: string,
  { shoot, tool, view }: Tool
): Promise<void> => {
  const page = await context.newPage();
  page.setDefaultTimeout(ACTION_TIMEOUT);
  await page.setViewportSize(view === "wide" ? WIDE : PANEL);
  if (view === "panel") {
    await page.addInitScript((id) => {
      localStorage.setItem("hoh-tools.extension.tool", id);
    }, tool);
  }
  await page.goto(
    `${root}${view === "wide" ? `tools.html#${tool}` : "sidepanel.html"}`
  );
  try {
    await shoot(page, saver(page));
  } catch (error) {
    await page.screenshot({ path: path.join(tmpdir(), `docs-${tool}.png`) });
    throw new Error(`${tool} (${view}) failed; see docs-${tool}.png`, {
      cause: error,
    });
  } finally {
    await page.close();
  }
};

if (!existsSync(EXTENSION)) {
  throw new Error(
    "Build the extension first: bun run --cwd ../extension build"
  );
}

const wanted = process.argv.slice(2);
const queue = TOOLS.filter(
  ({ names }) =>
    wanted.length === 0 ||
    names.some((name) => wanted.some((start) => name.startsWith(start)))
);
const profile = await mkdtemp(path.join(tmpdir(), "hoh-docs-"));
const context = await chromium.launchPersistentContext(profile, {
  args: [
    `--disable-extensions-except=${EXTENSION}`,
    `--load-extension=${EXTENSION}`,
  ],
  channel: "chromium",
  colorScheme: "dark",
  deviceScaleFactor: PIXEL_RATIO,
  locale: "en-GB",
  reducedMotion: "reduce",
  timezoneId: "UTC",
});
const failures: unknown[] = [];
try {
  const worker =
    context.serviceWorkers().at(0) ??
    (await context.waitForEvent("serviceworker"));
  await worker.evaluate(
    async (data) => {
      // The extension's own global; this function runs in its background worker.
      const { chrome } = globalThis as unknown as {
        chrome: {
          storage: { local: { set: (items: object) => Promise<void> } };
        };
      };
      await chrome.storage.local.set(data);
    },
    await gameData()
  );
  const root = new URL(".", worker.url()).href;

  const attempt = async (tool: Tool): Promise<void> => {
    try {
      await shootTool(context, root, tool);
    } catch (error) {
      failures.push(error);
      process.stderr.write(
        `${String(error)}: ${String((error as Error).cause)}\n`
      );
    }
  };
  const run = async (): Promise<void> => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      await attempt(next);
    }
  };
  // The panel opens on the last tool used in any window, so nothing else may run next to it.
  const panels = queue.filter(({ view }) => view === "panel");
  queue.splice(0, queue.length, ...queue.filter(({ view }) => view === "wide"));
  for (const panel of panels) {
    await attempt(panel);
  }
  await Promise.all(Array.from({ length: PARALLEL_TOOLS }, run));
} finally {
  await context.close();
  await rm(profile, { force: true, recursive: true });
}
if (failures.length > 0) {
  throw new AggregateError(failures, "Some screenshots failed");
}
