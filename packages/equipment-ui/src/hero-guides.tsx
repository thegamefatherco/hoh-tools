import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@hoh-tools/ui/components/alert";
import { PageHeader } from "@hoh-tools/ui/components/page-header";
import { useState } from "react";

import { GuideList } from "./guide-list.tsx";
import { GuidePage } from "./guide-page.tsx";
import type { GuideView } from "./guide-page.tsx";
import { useGuides } from "./use-guides.ts";

interface OpenGuide {
  id: string;
  view: GuideView;
}

/** The builds page: the player's builds for every hero. Client-only, and needs no game data. */
export const HeroGuides = () => {
  const { add, change, guides, remove, saveFailed } = useGuides();
  const [heroId, setHeroId] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenGuide | null>(null);
  const guide = guides.find(({ id }) => id === open?.id);

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      <PageHeader
        description="Your own builds and guides, for every hero of the game."
        title="Builds"
      />
      {saveFailed && (
        <Alert variant="destructive">
          <AlertTitle>Your last change could not be saved</AlertTitle>
          <AlertDescription>
            The browser&apos;s storage is full or blocked. Export your builds
            before closing this page.
          </AlertDescription>
        </Alert>
      )}
      {open === null || guide === undefined ? (
        <GuideList
          guides={guides}
          heroId={heroId}
          onAdd={add}
          onCreate={(created) => {
            add([created]);
            setOpen({ id: created.id, view: "edit" });
          }}
          onHeroChange={setHeroId}
          onOpen={({ id }) => {
            setOpen({ id, view: "read" });
          }}
          onRemove={({ id }) => {
            remove(id);
          }}
        />
      ) : (
        <GuidePage
          guide={guide}
          key={guide.id}
          onBack={() => {
            setOpen(null);
          }}
          onChange={(apply) => {
            change(guide.id, apply);
          }}
          onViewChange={(view) => {
            setOpen({ id: guide.id, view });
          }}
          view={open.view}
        />
      )}
    </div>
  );
};
