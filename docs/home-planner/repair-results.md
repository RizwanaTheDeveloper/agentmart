# Planner repair: results

Date: 29 December 2026. This is the state **after** the repair described in [repair-audit.md](repair-audit.md).
The planner makes concept layouts. It does not check local building rules, fire safety or structure.

## Before and after

The same 140 plans were measured with the same checker: every type on 20×30, 30×40, 30×50 and 40×60 ft or the larger plots
its type needs, with the road on all four sides.

| | Before | After |
|---|---|---|
| Plans that fit their plot | 88 | 92 |
| Fitting plans with an impossible placement | 87 | **0** |
| Errors (blocked doors, overlaps, pieces in walls) | 888 | **0** |
| Warnings (mostly long, narrow rooms) | 535 | 32 |
| Enclosed rooms left empty | 245 | 5 |

| Type | Fit / plans | Errors before → after | Warnings before → after |
|---|---|---|---|
| 1BHK | 16 / 16 | 60 → 0 | 38 → 0 |
| 2BHK | 12 / 16 | 89 → 0 | 70 → 8 |
| 3BHK | 8 / 16 | 75 → 0 | 45 → 0 |
| 4BHK | 4 / 16 | 56 → 0 | 21 → 2 |
| 3BHK, 2 floors | 4 / 16 | 110 → 0 | 54 → 6 |
| Duplex | 12 / 12 | 139 → 0 | 67 → 0 |
| Villa | 8 / 8 | 123 → 0 | 84 → 8 |
| Mansion | 4 / 8 | 62 → 0 | 40 → 0 |
| Theatre | 8 / 8 (was 4) | 6 → 0 | 10 → 4 |
| Resort | 4 / 8 | 95 → 0 | 73 → 0 |
| Commercial | 12 / 16 | 73 → 0 | 33 → 4 |

A plan that does not fit is refused with the reason. It is never squeezed in.

## What changed, by phase

| Phase | Files | Correction |
|---|---|---|
| 1 Audit | `validate.ts` (new) | A checker that measures finished designs |
| 2 Geometry | `engine.ts`, `convert.ts`, `model.ts`, `viewer3d.ts`, `walk.ts` | Windows keep clear of doors; balconies and terraces are open floors with railings; stairs open from the corridor at the same place on every floor; lifts are a normal-size shaft behind a lift hall |
| 3 Rooms | `program.ts`, `layout.ts`, `rooms.ts`, `seating.ts` (new) | Bath, dressing and walk-in open from their bedroom; pantry and utility from the kitchen; guest rooms have an entry and bath; theatres have rows, aisles, wheelchair places, an open stage and two hall doors; sizes the person enters decide the room sizes |
| 4 Furniture | `furnish.ts` (new), `catalog.ts` | Each piece is placed only where it is clear of walls, doors, door swings, windows and other pieces. A smaller piece is tried next, then it is left out and the checker says so |
| 5 2D | `render.ts`, `symbols.ts` (new), `FloorPlan.tsx` | Room names avoid furniture and dimension lines; the preview draws the same furniture, stairs and doors as the editor; windows sit inside their wall |
| 6 3D | `viewer3d.ts` | Same chairs, trees, railings and openings as 2D; terraces have a floor |
| 7 One model | `convert.ts`, `model.ts` | Preview, 2D and 3D read one document. The saved format is unchanged |
| 8 Checks | `validate.ts`, `ui.ts`, `ops.ts` | A "Design check" list in the editor with errors, warnings and ideas, each with advice; resizing a room carries its furniture |
| 9 Tests | `test-planner-design.cjs` (new), `test-planner.cjs` | See below |

## Tests

| Check | Result |
|---|---|
| Existing planner tests | 66 of 66 pass |
| New design tests | 25 of 25 pass |
| Validation matrix ([table](validation-results.md)) | 70 fit, 12 refused with a reason, 0 failed |
| Type checks (buyer app, planner studio), lint of the planner | Clean |
| Calculators, currency, bank loan, notifications, landmarks, nearby map, warm targets, API requests, seller CRDA, master plan | Pass |
| `test:apk-fields` | **Not run**: it starts its own seller server, which Next.js refuses while another one is running |

The new tests include 480 rooms of random size with doors on random sides, and 12 kinds of fault planted on purpose to prove
the checker finds them.

Four existing tests were changed because the behaviour changed on purpose:
- a wardrobe may stand on any wall, as long as it backs onto it;
- carpet area leaves out the open car porch;
- bathroom and store windows have a high sill (150 cm), for privacy;
- walls to a balcony count as outer walls.

The duplex quick start now suggests a 35 × 50 ft plot, because the duplex fits there (it was 45 × 65).

## Known limits

- 32 warnings remain, nearly all rooms just over 2 to 1: pooja and store in the automatic houses, and some utility rooms and stores.
  One two-floor 3BHK has a dining room without a window.
- Five very small dressing rooms stay empty because no wardrobe fits.
- Theatre floors are flat, not stepped. Seat counts are for planning, not for a licence.
- Flats in an apartment building are planned as whole units, not divided into rooms.
- In small bathrooms the room name can still touch a fitting; zooming in separates them.
- Checked in a desktop browser, not on a phone.

## Screenshots

| | |
|---|---|
| ![Villa upper floor](screenshots/repair-villa-2d-1.png) Villa, upper floor | ![Villa in 3D](screenshots/repair-villa-3d-0.png) Villa, ground floor in 3D |
| ![Theatre](screenshots/repair-theatre-2d-0.png) Theatre, 60 × 100 ft | ![Resort](screenshots/repair-resort-2d-1.png) Resort, upper floor |
| ![Mansion](screenshots/repair-mansion-2d-0.png) Mansion | ![Offices](screenshots/repair-shop-2d-1.png) Commercial, office floor |
