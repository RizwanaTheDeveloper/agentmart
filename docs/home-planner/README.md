# Home Planner rebuild: report and results

The buyer app's 2D/3D Indian house planner was rebuilt in nine stages on the `praveen` branch. This document is the
brief's final deliverables in one place:
- the root-cause report;
- the architecture;
- the Indian room presets;
- the layout generator;
- the 2D and 3D planners;
- the automated test results;
- screenshots.

The planner produces concept layouts. It does **not** check compliance with any local building bye-law or approval rule.
The room minimums follow the National Building Code of India 2016 where noted, as settings, and the setbacks are whatever
the person enters.

| Stage | Commit | What changed |
|---|---|---|
| 1 | — | Inspection, root-cause report, recommended architecture (no code changes) |
| 2 | 18801dd | Outer walls on the buildable edge; one clear room size in the generator, 2D and 3D |
| 3 | c126840 | Indian room presets; a fit check before layout; no silent resizing |
| 4 | 9f3cedb | Constraint-based Indian house generator |
| 5 | 513ad4a | 2D editor: furniture turn and resize handles, wall snapping, dimension lines |
| 6 | aac5ca2 | 3D: dog-leg stairs, Indian kitchen platform, wet-room fittings, walk-through |
| 7 | b970300 | Irregular four-sided plots |
| 8 | 1f84eb3 | Validation matrix, results, screenshots, this report |
| 9 | (this) | Known limits fixed (stairs in the walk-through, kitchen window sill, fridge), corner-cut and L-shaped plots, better Vastu on south- and west-facing plots, room-list homes checked and fixed |
| 10 | — | Repair of room arrangement, furniture placement and 2D/3D agreement for every building type: [audit](repair-audit.md), [results](repair-results.md) |

## 1. Root causes found (stage 1)

Before any changes, the 38 existing tests passed but checked only structure. Measuring every room on the brief's plots
showed impossible rooms: a 1BHK bedroom 46.9 × 16 ft on 40 × 60, bathrooms 16–20 ft long and under 5 ft wide, and a
3BHK main bedroom 0.4 ft wide on 20 × 30.

1. **Room sizes came from the plot, not from the rooms.** The plot was cut into strips and the leftover length was
   shared out, so a bedroom became "whatever depth was left".
2. **Rooms were silently squeezed.** Rooms were shrunk to as little as 55–75% to make them fit, which the brief forbids.
3. **No fit check before placing rooms.** Layouts were built first and judged afterwards.
4. **The generator and the editor put walls in different places.** Outer walls stuck 4.5 in into the setback, and the
   same room showed two different areas.
5. **Vastu and adjacency were scored, never used to place rooms.** Only 16 fixed arrangements were tried, and the pooja
   room could never reach the north-east.
6. **Room types were missing or switched off.** There was no utility room, no passage, no named children's or guest
   bedrooms, and only rectangular plots.
7. **Three length units were in use** (feet, centimetres, and feet or metres on input).

**Kept from the original:**
- the plan document (centimetres, polygon rooms, walls worked out from room edges, versioned save format);
- 2D and 3D drawing from that same document;
- undo/redo, snapping, the furniture catalogue and the CC0 models.

None of the four reference repositories generates layouts. Two (openPlan3D, arcada-planner) are MIT licensed but are
web-only drawing tools. The other two (interior-designer, room-configurator) have no licence, so their code cannot be
reused. We kept our own editor and wrote our own generator.

**Units:** centimetres are the single unit for plan documents, rather than the millimetres the brief suggests. Every
saved plan is already in centimetres, and feet convert exactly (1 ft = 30.48 cm). The generator works in feet.

## 2. Architecture

```
PlanInput (wizard: plot, facing, setbacks, rooms)
  │
  ├─ engine.ts        buildPlan: buildable area, fit check, candidate layouts, doors, windows, Vastu review, budget
  │    ├─ plot.ts     irregular plots: outline from four sides, setback inset, largest house rectangle
  │    ├─ rooms.ts    Indian room presets (min / ideal / max, zone, Vastu, NBC source)
  │    ├─ capacity.ts fit check: the rooms' minimum areas plus walls against the buildable area
  │    ├─ layout.ts   constraint-based generator (guillotine arrangements, hard rules, scoring)
  │    └─ walls.ts    wall contact rules shared with the editor
  │
  ├─ convert.ts       Plan (feet) → PlanDoc (cm): rooms on wall centre-lines, openings, starter furniture
  │
  └─ PlanDoc ──┬─ planner-studio 2D (render.ts, input.ts, ops.ts)       one document,
               ├─ planner-studio 3D (three/viewer3d.ts, walk.ts)         both views
               └─ stairs.ts: stair geometry used by both 2D and 3D
```

Files are in `frontend/buyer/src/planner/` and `frontend/planner-studio/src/`. The studio is bundled into the buyer app
with `npm run build:studio`.

**Compatibility:** saved projects and documents keep version 1. New fields (`shape`, `vastu`, `plot.pts`) are optional.

## 3. Indian room presets

Smallest clear size accepted, typical size, largest before the room counts as oversized, and preferred Vastu zones.
"NBC 2016" figures are converted exactly from metric. In the automatic house only the main bedroom has to meet
9.5 m²; the living room is held to 7.5 m².

| Room | Minimum (width, area) | Ideal (ft) | Maximum (ft) | Vastu zones | Source |
|---|---|---|---|---|---|
| Living room | 7.9 ft, 102.3 sq ft (80.7 in the automatic house) | 12 × 15 | 18 × 24 | NE, N, E | NBC 2016 |
| Dining room | 7 ft, 56 sq ft | 10 × 11 | 14 × 16 | W, E, S | practice |
| Kitchen | 5.9 ft, 53.8 sq ft | 8 × 10 | 12 × 15 | SE, NW | NBC 2016 |
| Utility / wash area | 3.5 ft, 16 sq ft | 5 × 6 | 7 × 10 | NW, SE | practice |
| Pooja room | 3 ft, 9 sq ft | 4 × 5 | 7 × 8 | NE, N, E | practice |
| Master bedroom | 7.9 ft, 102.3 sq ft | 12 × 14 | 16 × 20 | SW, S, W | NBC 2016 |
| Children's bedroom | 7.9 ft, 80.7 sq ft | 10 × 12 | 14 × 16 | W, NW, S | NBC 2016 |
| Guest bedroom | 7.9 ft, 80.7 sq ft | 10 × 11 | 14 × 16 | NW, W | NBC 2016 |
| Attached bathroom | 3.9 ft, 30.1 sq ft | 5 × 8 | 8 × 10 | W, NW, S | NBC 2016 |
| Common bathroom | 3.9 ft, 30.1 sq ft | 5 × 7.5 | 8 × 10 | W, NW | NBC 2016 |
| Staircase | 6.4 ft, 64 sq ft | 8 × 11 | 10 × 15 | S, W, SW | NBC 2016 |
| Balcony | 3.5 ft, 21 sq ft | 4.5 × 10 | 7 × 18 | N, E, NE | practice |
| Passage | 3.3 ft wide | 3.5 wide | 5 wide | — | NBC 2016 |
| Parking | 9 ft, 135 sq ft | 10 × 16 | 12 × 18 | NW, SE | practice |
| Entrance foyer | 4 ft, 24 sq ft | 7 × 8 | 12 × 12 | NE, N, E | practice |

## 4. Layout generator

The generator is deterministic: the same input always gives the same plan. It builds every arrangement of the rooms for
the plot, sizes each room within its preset range, and rejects any arrangement that breaks a hard rule. It never squeezes
a room below its minimum. When nothing fits, the planner says why instead of drawing a squeezed plan, and offers
alternatives that do fit.

**Arrangements:** public rooms at the front, a service zone, and a private zone, with variations:
- mirrored or not;
- separate or combined dining;
- with or without a passage;
- four kitchen positions;
- pooja at the front;
- paired or stacked bedrooms and baths;
- bedroom lobbies;
- porch side.

**Hard rules:**
- Rooms don't overlap, and everything stays inside the setbacks.
- The entry is on the road side.
- Every room can be reached through doors:
  - an attached bath only from its own bedroom;
  - a common bath from a hall or passage.
- The kitchen and dining room share a wall of at least 3 ft.
- Bedrooms, the living room and the kitchen each have an outer wall long enough for a window.
- No long strip rooms.
- Every room is within its size range.

**Preferences (scored):**
- closeness to ideal sizes and proportions;
- Vastu, when on: kitchen SE/NW, main bedroom SW, pooja NE, stairs S/W, centre free of kitchen, baths and stairs, and a
  good entrance third;
- plumbing kept together;
- a dining room with light;
- compactness.

Up to 16 fitting arrangements are offered as layout choices.

**Room types and floors:** 1, 2 and 3 BHK and custom room lists. Living, dining, Indian kitchen, utility, pooja,
master, children's and guest bedrooms, attached and common baths, staircase, balcony, passage, parking and foyer. Two-
and three-storey houses have stacked stairs, and upstairs rooms are remapped: porch to open terrace, front lounge to
balcony, kitchen to study or store.

## 5. 2D planner

The 2D editor (planner-studio, served in a WebView) works on the same document the generator writes.

- **Walls and openings:** walls are worked out from room edges, one inner wall where rooms touch, with correct
  thickness. Doors have their swing and opening side; windows sit on outer walls.
- **Labels and dimensions:** room labels show clear sizes and areas. Dimension chains run along every side, from the
  outer face through inner wall centre-lines, with overall sizes kept off the road side.
- **Editing:** drawing, moving and resizing rooms, which carries their doors and furniture along. Typed sizes, undo and
  redo, copy and paste, a grid and snapping, and a measuring tool.
- **Furniture:** a catalogue, with turn handles in 15° steps, corner resize, and backing onto a wall when brought near
  one.
- **Stairs and plot:** stairs are drawn as real flights with an UP arrow. Irregular plots show their boundary, each
  side's length and the setback outline.

## 6. 3D planner

The 3D view (three.js) is built from the same document, so it always matches the 2D plan.

- **Building:** wall heights and thicknesses from the floor settings, real door and window openings with leaves and
  glass, floors, ceilings (the slab above) and a roof with parapet.
- **Stairs:** dog-leg RCC stairs with a half landing and steel handrails. Risers are at most 19 cm and treads 22–30 cm.
  There is an opening in the floor above, and a headroom (mumty) on the terrace.
- **Indian kitchen:** an L-shaped 60 cm granite platform on walls without doors. Base cabinets with shutters, a
  splash-back, and upper cabinets left open over windows. A gas hob with a chimney (where there's no window behind it),
  and a steel sink. The cook faces east where the doors allow. Kitchen windows have a 110 cm sill (head at 210 cm), so
  they clear the 90 cm platform, and the splash-back tiles run up to the sill.
- **Fridge:** built in the scene (body, freezer door above, seam, handles, kick plate) at the size given, instead of a
  stretched model.
- **Bathrooms:** tiled walls to 7 ft, WC and basin off the door wall, a shower with geyser and bucket, and a mirror. The
  wash area has a washing machine and sink.
- **Furniture:** beds, sofas, dining tables with chairs, wardrobes, TV units, and so on (Kenney CC0 models).
- **Multiple floors:** a floor-by-floor view.
- **Camera:** orbit, top and corner views, and a walk-through at eye level. You drag to look and use the arrow buttons
  or W A S D to move. Walls stop you, doorways let you through, and you can walk up and down the stairs to the next
  floor, riser by riser. You can't step off the side of a flight or into the stair well. The floor tabs still jump
  straight to a floor.

## 7. Plots that are not rectangles

Three shapes can be entered on the planner's plot step (Plot shape):
- **Four unequal sides,** as the sale deed gives them: frontage, rear width, left and right sides, and which front corner
  is square to the road.
- **Corner cut:** a rectangle with one corner cut off on the slant, as at a road junction. You give how far the cut runs
  along the front (or rear) and along the side.
- **L-shaped:** a rectangle with a rectangular notch out of one corner. You give the notch's width and depth.

Each boundary keeps the margin of the side it faces: an edge facing the road keeps the front margin, the inner edges of
a notch keep the rear (or front) and side margins, and a 45° splay keeps the larger of its two. Margins are measured
square to each edge, and a notch's inner corner stays square. The house is laid out in the largest rectangle, square to
the road, that fits inside the margins (nearest the road when two are within 2%). The rest stays open, and the plan says
so. Plot area, the compound wall, the gates, the 2D outline and the 3D ground follow the real boundary.

**Limits:** sides are straight and the frontage runs straight along the road. A four-sided plot with a corner bent
inwards is not supported, and a notch or cut is one per plot.

## 8. Automated tests and results

Run from `frontend/`:

```
node --experimental-strip-types --test scripts/test-planner.cjs        # 66 tests
node --experimental-strip-types scripts/planner-report.mjs --write     # validation matrix → validation-results.md
npx tsc --noEmit -p buyer && npx tsc -p planner-studio --noEmit
```

**Latest run:** 66 of 66 tests pass. Both TypeScript projects compile and lint is clean.

The **validation matrix** covers the brief's section 8. It runs every brief plot (20 × 30, 30 × 40, 40 × 60, 50 × 80)
× 1/2/3 BHK × all four facings, two-storey 3BHK houses, seven irregular plots (four unequal sides, corner cuts and
L-shapes), and room-list homes (the villa and duplex quick starts and a 3BHK from the person's own room list, each on
all four facings): 82 configurations in all. It checks each one for:
- **Plot area:** frontage × depth, or the irregular outline's area.
- **Buildable area:** exactly the plot less its setbacks, or inside the inset outline.
- **Room sizes:** every room at or above its preset minimum, and none narrower than asked.
- **No overlap:** rooms don't share area, all are inside the plot, and none is in the setback.
- **Wall connectivity:** every wall end meets another wall, and every room is enclosed on all sides.
- **Doors and windows:**
  - on walls;
  - every room reachable through doors from the main door (from the stairs upstairs);
  - windows on outer walls;
  - bedrooms, living room and kitchen each have a window.
- **2D/3D sync:**
  - every room's clear size in the document equals the generator's (to 1 cm);
  - every opening is cut into a wall the 3D view finds, and fits under the slab;
  - each stair stays inside its room and rises exactly one floor.
- **Save and reload:** the document survives a JSON round trip unchanged, and the saved inputs rebuild the same plan.

**Result:** 70 configurations fit and pass every check. The other 12 are refused with the reason:

| Plot | 2BHK | 3BHK with car porch |
|---|---|---|
| 20 × 30 | refused | refused |
| 30 × 40 | — | refused |

The full table is in [validation-results.md](validation-results.md).

The report also counts the Vastu review of the automatic house by road side. Stage 9 changes (rectangular plots that
fit, 11 per road side; plans passing / needing review / failing each check):

| Road side | Kitchen SE | Main bedroom SW | Pooja NE | Bathrooms W/NW | Entrance | Failed checks in all |
|---|---|---|---|---|---|---|
| South, before | 6 / 2 / 3 | 2 / 0 / 9 | 1 / 1 / 5 | 3 / 4 / 4 | 10 / 0 / 1 | 22 |
| South, after | 6 / 1 / 4 | 4 / 1 / 6 | 5 / 1 / 1 | 5 / 2 / 4 | 11 / 0 / 0 | 15 |
| West, before | 3 / 4 / 4 | 2 / 0 / 9 | 1 / 1 / 5 | 0 / 7 / 4 | 10 / 0 / 1 | 23 |
| West, after | 5 / 3 / 3 | 3 / 1 / 7 | 5 / 2 / 0 | 0 / 6 / 5 | 11 / 0 / 0 | 15 |

North- and East-facing plots change little. The main bedroom stays in the south-west on all 22. On North-facing plots
one kitchen goes from review to fail, while one more pooja reaches the north-east and two more plans keep the centre
free. On East-facing plots two more kitchens reach the south-east and three more plans keep the centre free, and one
bathroom goes from review to fail. On both, one stair goes from south/west to review. What changed:
- two new arrangements: a pooja room at the end of the back row (the north-east on these plots), with a store behind it
  opening from the bedroom beside it; and on a 1BHK, the bedroom in the front row with the kitchen and dining behind;
- an arrangement that breaks a rule only because it was stretched (a bathroom drawn as a long strip beside a deep
  room) is tried again at the size its rooms want;
- the main rules (kitchen, main bedroom, pooja, entrance) weigh half as much again as the others when plans are compared;
- the main door slides along its wall, still in a good third where it can, when only then is there room for a window
  beside it (a living room is never left without daylight).

The main bedroom still misses the south-west on most of these plots: there it has to be at the front beside the
living room, and on plots up to 40 ft wide the front row can't take the living room, the kitchen and the main bedroom
with its bathroom at their sizes. The review says so for each plan.

Building this matrix found real problems, all fixed:
- **Room-list homes:** shrinking a suggested room list to fit the plot kept each room at its minimum clear size, but list
  sizes run wall to wall, so a foyer could end up 3.5 ft clear. The shrink now allows for the walls, the entry never
  narrows below its minimum, and rooms people walk through are checked against their minimums too.
- **Living room daylight:** a living room whose only outer wall held the main door could be left without a window. The
  door now slides along the wall to leave room for one, and a home room still left without a window is an error, so such
  an arrangement is never picked.
- **Wall thickness:** where one side of a room faced an open car porch for half its length and rooms for the other half,
  the generator and the 2D/3D document could take different wall thicknesses (a 6 cm difference). Both now count the
  outer wall when the two lengths are within a foot.
- **Upper lounge:** on some two-storey houses the room over the dining room was
named "Lounge" but had no outer wall for a window. It now becomes an "Upper lobby", the hall the bedrooms open from, and
stays a lounge wherever it can have a window.

## 9. Screenshots

Taken from the built planner studio with headless Chrome.

| | |
|---|---|
| ![20 × 30 1BHK](screenshots/2d-20x30-1bhk-east.png) 20 × 30 ft, 1BHK, east-facing | ![30 × 40 2BHK](screenshots/2d-30x40-2bhk-north.png) 30 × 40 ft, 2BHK, north-facing |
| ![40 × 60 3BHK](screenshots/2d-40x60-3bhk-east.png) 40 × 60 ft, 3BHK with car porch, east-facing | ![50 × 80 G+1](screenshots/2d-50x80-3bhk-g1-south.png) 50 × 80 ft, 3BHK G+1 ground floor, south-facing |
| ![Irregular plot 2D](screenshots/2d-irregular-3bhk-north.png) Irregular plot (40 ft front, 48 ft rear), 2D | ![Irregular plot 3D](screenshots/3d-irregular-3bhk-north.png) The same plot in 3D |
| ![3D house](screenshots/3d-40x60-3bhk-g1-ground.png) 40 × 60 3BHK G+1, ground floor in 3D | ![Kitchen](screenshots/3d-kitchen.png) Indian kitchen: granite L platform, hob and chimney, sink, upper cabinets, the window above the platform, fridge |
| ![Stairs](screenshots/3d-stairs.png) Dog-leg stair with half landing and handrail | ![Bathroom](screenshots/3d-bathroom.png) Bathroom: wall tiles, shower with geyser, WC |
| ![Walk-through](screenshots/3d-walkthrough.png) Walk-through at eye level, from the main door | ![Corner cut](screenshots/2d-cornercut-2bhk-east.png) 40 × 60 ft with the front-left corner cut 10 × 10 ft, east-facing |
| ![L-shaped plot 2D](screenshots/2d-lshaped-2bhk-east.png) L-shaped 45 × 65 ft plot, 12 × 15 ft notch at the front right, east-facing | ![L-shaped plot 3D](screenshots/3d-lshaped-2bhk-north.png) L-shaped 40 × 60 ft plot, 15 × 20 ft notch at the rear left, in 3D |

## 10. Known limits

- **Vastu:** placement is scored, so on West- and South-facing plots some rooms can't all reach their best zones at once
  (see section 8). The Vastu review says which.
- **Models:** furniture other than the kitchen pieces and the fridge is stretched to its catalogue size.
- **Speed:** a configuration that doesn't fit takes up to about 1 s, while it looks for alternatives.
- **Plot shapes:** see section 7.
