import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { Toaster } from "@hoh-tools/ui/components/sonner";
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

import { PAGE_SCROLL_ID } from "@/lib/page-scroll";

import Header from "../components/header";

import appCss from "../index.css?url";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootDocument,

  head: () => ({
    links: [
      {
        href: appCss,
        rel: "stylesheet",
      },
    ],
    meta: [
      {
        charSet: "utf-8",
      },
      {
        content: "width=device-width, initial-scale=1",
        name: "viewport",
      },
      {
        title: "HoH Tools",
      },
    ],
  }),
});

function RootDocument() {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <head>
        <HeadContent />
      </head>
      <body className="overflow-hidden">
        <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]">
          <Header />
          {/* A size container: a page can fill the space under the header with 100cqh. */}
          <ScrollArea
            viewportClassName="[container-type:size]"
            viewportProps={{ "data-scroll-restoration-id": PAGE_SCROLL_ID }}
          >
            <Outlet />
          </ScrollArea>
        </div>
        <Toaster richColors />
        <TanStackRouterDevtools position="bottom-left" />
        <Scripts />
      </body>
    </html>
  );
}
