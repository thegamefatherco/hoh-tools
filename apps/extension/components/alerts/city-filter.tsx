import { cityLabel } from "@hoh-tools/city-layout/label";
import { BUILDING_DATA } from "@hoh-tools/gamedata/buildings";
import { Button } from "@hoh-tools/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { ChevronDown } from "lucide-react";

const { cultures } = BUILDING_DATA;

const summaryOf = (muted: readonly string[]): string => {
  const shown = cultures.filter((culture) => !muted.includes(culture));
  if (shown.length === cultures.length) {
    return "All cities";
  }
  if (shown.length === 0) {
    return "No cities";
  }
  return shown.length <= 2
    ? shown.map(cityLabel).join(", ")
    : `${shown.length} of ${cultures.length} cities`;
};

/** The cities alerts are about, on all worlds. */
export const CityFilter = ({
  muted,
  onChange,
}: {
  muted: readonly string[];
  onChange: (culture: string, isMuted: boolean) => void;
}) => (
  <div className="flex items-center justify-between gap-2 text-xs">
    <span aria-hidden className="font-medium">
      Cities
    </span>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={`Cities: ${summaryOf(muted)}`}
            size="sm"
            variant="outline"
          />
        }
      >
        {summaryOf(muted)}
        <ChevronDown aria-hidden data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {cultures.map((culture) => (
          <DropdownMenuCheckboxItem
            checked={!muted.includes(culture)}
            key={culture}
            onCheckedChange={(isOn) => {
              onChange(culture, !isOn);
            }}
          >
            {cityLabel(culture)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
);
