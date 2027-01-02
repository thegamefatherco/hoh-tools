# UX Audit: HoH Tools extension

**Perspective**: UX Engineer **Date**: 2027-01-02 **Plan**: None. This audits the extension as it was at `b4c30d9`; the fixes were made on `refactor/ux-ui` right after.

## Plan Summary

Nine tools for Heroes of History players, in a browser side panel or a full tab. Each tool works well alone, but each solved the same interface problems in its own way, and the system was often silent or wrong about loading and failures.

## User Journey Map

| Step | Before | What happened | Now |
| --- | --- | --- | --- |
| Find a tool | WARN | A flat menu of nine, without groups or icons; two clicks per switch | OK: a grouped sidebar in the tab, a grouped menu in the panel |
| Open a tool | FAIL | "No equipment yet" could show before saved data had loaded; Alerts and Battle log were blank | OK: a skeleton, then data, an empty state or an error with **Try again** |
| Pick a world | WARN | Chosen again in every tool | OK: one choice for all tools, until the page closes |
| Run the city search | FAIL | **Optimize** was at the end of the third sidebar panel, out of view | OK: in view on open, and it stays there while scrolling |
| Change a setting | FAIL | A failed save reached only the console | OK: a toast, and the control shows the saved state |
| Delete something | WARN | Reminders, sounds and the call log went at once | OK: asks once, like builds and battles |
| Understand a disabled button | FAIL | The reason was in a tooltip that disabled buttons never show | OK: written on or next to the button |
| Read a page | WARN | More than 20 heading styles; in Alerts an `h2` was larger than the `h1` | OK: one scale |

## Verdict: APPROVE WITH CHANGES

The changes below are made, except where noted.

## Critical Issues (Must Fix)

| # | Issue | Step in Journey | Impact on User | Fix |
| --- | --- | --- | --- | --- |
| 1 | Loading and failed reads looked like "no data" | Open a tool | Players reload the game to fix something that isn't broken | `lib/loadable.ts`, `hooks/use-stored.ts`, `components/not-ready.tsx` |
| 2 | Failed saves were silent | Change a setting | An alert the player believes is on never comes | `components/report-save.ts`, used by alert settings, reminders, sounds and the battle log |
| 3 | The city tool's main action was off screen | Run the city search | New players fill in the page and don't find how to start | `city-layout-ui/src/run-bar.tsx` |
| 4 | Reasons for disabled buttons never showed | Equip, find a team, new build | A dead end without an explanation | Visible text; **New build** stays enabled and moves to the hero picker |
| 5 | A battle that failed to load said "Nothing more is known" | Open a battle | Looks like lost data | Separate error with **Try again** |

## Recommendations

| # | Issue | Impact | Fix |
| --- | --- | --- | --- |
| 1 | Alerts mixed live status with settings in one scroll | Hard to scan, settings far from the top | Three tabs: Now, Alerts, Delivery |
| 2 | Pausing alerts had no visible consequence | A forgotten pause looks like a broken alert | A notice with **Resume** on every tab |
| 3 | Reset offered two destructive buttons side by side, one general text for both | Easy to reset every city by mistake | Two menu items, each confirmed by name |
| 4 | Model options had the same weight as everyday ones | Too much to weigh up before the first search | Folded under **Advanced** |
| 5 | "No matches" had no way out | Players have to find which filter to undo | **Reset filters** in place of the list |

## Nice-to-Haves (not done)

| # | Suggestion | Rationale |
| --- | --- | --- |
| 1 | Keep a tool's open view when switching tools | Coming back from Team to Equipment starts at Heroes again |
| 2 | Move the game call recorder out of the Equipment advisor | It is a debug tool on a page every player sees |
| 3 | Say on the web home page that an extension exists | The web app shows two of nine tools |

## Interaction Consistency Check

- **Views of a tool** are `Tabs`; **option sets** are `Segmented`, on ShadCN's `ToggleGroup`.
- **Small deletes** use `ConfirmButton`; **resets** use `AlertDialog`; **selling** keeps its hold-to-confirm, which fits an action in the game that can't be undone.
- **Page-level errors** are `Alert`; **failed saves** are toasts.
- **Warnings and gains** use the `warning` and `positive` tokens. Rarity and hero colours stay as they are: they are the game's.

## Verdict Details

- Discoverability: PASS
- Flow Completeness: PASS
- Error Recovery: PASS
- Feedback & Status: PASS
- Consistency: PASS
