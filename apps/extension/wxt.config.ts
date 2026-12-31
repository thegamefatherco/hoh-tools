import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  manifest: ({ browser }) => ({
    // A toolbar button without a popup: clicking it opens the side panel on game tabs.
    action: {},
    description: "Heroes of History tools in a side panel next to the game.",
    // Lets the background read the URL of game tabs, without the broad "tabs" permission.
    host_permissions: [
      "*://*.heroesgame.com/*",
      "*://*.heroesofhistorygame.com/*",
    ],
    name: "HoH Tools",
    permissions: [
      "alarms",
      "notifications",
      // Plays the alerts' sounds; Firefox's background can do that itself.
      ...(browser === "firefox" ? [] : ["offscreen"]),
      // What the tools read from the game.
      "storage",
      // The player's sounds and the call recorder together pass the usual 10 MB.
      "unlimitedStorage",
    ],
    // The proxy the content script injects into game pages (entrypoints/injected.ts).
    web_accessible_resources: [
      {
        matches: ["*://*.heroesgame.com/*", "*://*.heroesofhistorygame.com/*"],
        resources: ["injected.js"],
      },
    ],
  }),
  modules: ["@wxt-dev/module-react", "@wxt-dev/webextension-polyfill"],
  analysis: {
    enabled: false,
    keepArtifacts: false,
    template: "network",
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  webExt: {
    chromiumArgs: ["--user-data-dir=./.wxt/chrome-data"],
    chromiumPref: {
      devtools: {
        synced_preferences_sync_disabled: {
          skipContentScripts: false,
        },
      },
      extensions: {
        ui: {
          developer_mode: true,
        },
      },
    },
    firefoxArgs: ["--firefox-profile=./.wxt/firefox-data"],
    keepProfileChanges: true,
    openConsole: true,
    openDevtools: true,
    startUrls: [
      "https://zz0.heroesofhistorygame.com",
      "https://un0.heroesofhistorygame.com",
    ],
  },
  // hoh-tools-0.1.0-chrome.zip, the name the release workflow looks for.
  zip: {
    name: "hoh-tools",
  },
});
