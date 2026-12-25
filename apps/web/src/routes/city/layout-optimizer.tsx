import { CityLayoutOptimizer } from "@hoh-tools/city-layout-ui/city-layout-optimizer";
import { createModuleWorker } from "@hoh-tools/city-layout-ui/module-worker";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";

import Loader from "@/components/loader";

const CityLayoutPage = () => (
  <main>
    {/* The optimizer reads the remembered setup and starts web workers, so it renders on the client only. */}
    <ClientOnly fallback={<Loader />}>
      <CityLayoutOptimizer createWorker={createModuleWorker} />
    </ClientOnly>
  </main>
);

export const Route = createFileRoute("/city/layout-optimizer")({
  component: CityLayoutPage,
  head: () => ({
    meta: [
      { title: "City layout optimizer · HoH Tools" },
      {
        content:
          "Place Heroes of History buildings where culture boosts coins, food and goods the most.",
        name: "description",
      },
    ],
  }),
});
