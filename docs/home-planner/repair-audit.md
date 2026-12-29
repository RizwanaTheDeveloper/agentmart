# Planner repair: root-cause audit

Date: 29 December 2026. Scope: the existing Home Planner (`frontend/buyer/src/planner`, `frontend/planner-studio/src`).
This is the state **before** the repair. Results after it are in [repair-results.md](repair-results.md).

## How it was measured

A new design checker (`frontend/buyer/src/planner/validate.ts`) was run over 140 plans: 20×30, 30×40, 30×50 and 40×60 ft
(larger plots for villa, mansion, theatre and resort), roads on all four sides. 88 plans fit their plot.
**87 of those 88 contained at least one impossible placement.**

| Type | Plans | Refused (plot too small) | With errors | Errors | Warnings | Rooms left empty |
|---|---|---|---|---|---|---|
| 1BHK | 16 | 0 | 15 of 16 | 60 | 38 | 10 of 74 |
| 2BHK | 16 | 4 | 12 of 12 | 89 | 70 | 21 of 106 |
| 3BHK | 16 | 8 | 8 of 8 | 75 | 45 | 15 of 90 |
| 4BHK | 16 | 12 | 4 of 4 | 56 | 21 | 4 of 48 |
| 3BHK, 2 floors | 16 | 12 | 4 of 4 | 110 | 54 | 27 of 103 |
| Duplex | 12 | 0 | 12 of 12 | 139 | 67 | 20 of 176 |
| Villa | 8 | 0 | 8 of 8 | 123 | 84 | 16 of 152 |
| Mansion | 8 | 4 | 4 of 4 | 62 | 40 | 24 of 96 |
| Theatre | 8 | 4 | 4 of 4 | 6 | 10 | 20 of 28 |
| Resort | 8 | 4 | 4 of 4 | 95 | 73 | 28 of 140 |
| Commercial | 16 | 4 | 12 of 12 | 73 | 33 | 60 of 140 |

The commonest error by far was furniture standing in a doorway or door swing (803 cases).

## Root causes and corrections

| # | Area | File | Bug | Root cause | Correction |
|---|---|---|---|---|---|
| 1 | Furniture | `convert.ts` `furnishArea` | Furniture in doorways, over other pieces, across windows, blocking the way through | Each piece went to a fixed spot (centre or corner) and was clamped to the walls. Only the *side* a door was on was known, never its position or swing | Search real positions along the walls and accept only those that pass the shared rules in `validate.ts`; use a smaller piece, or leave it out |
| 2 | Furniture | `convert.ts` | Dining tables overlap walls and coffee tables | The chairs' floor space was ignored | Chairs come from one function (`catalog.ts` `chairsOf`) used by the checks, 2D and 3D |
| 3 | Furniture | `convert.ts`, `catalog.ts` | Auditorium, shops, reception, restaurant, gym, spa, stores and lobbies come out empty | No rules and no pieces existed for them | Rules per room type, and the missing pieces |
| 4 | Rooms | `program.ts` `layoutProgram` | Pooja rooms 3.8 to 1, toilets 7.2 to 1, guest rooms 2.9 to 1 | Every room was stretched across the full width beside the corridor | Small rooms share a strip side by side; room lengths follow sensible proportions |
| 5 | Rooms | `program.ts` | Bathrooms not attached to bedrooms, walk-in wardrobe away from the main bedroom, resort rooms without bathrooms | Rooms were placed one by one with no relation to each other | Rooms are grouped: bedroom + bath + dressing, kitchen + utility, guest room + bath + entry |
| 6 | Rooms | `program.ts` `order` | Rooms the person asked for can disappear | A front room moved beside the corridor kept the zone "front", which the ordering step left out | Every room moved is kept |
| 7 | Rooms | `program.ts` | Upstairs landing or balcony as wide as the house | The front row was filled by whatever was in it | Bedrooms or a lounge use the front row upstairs; the balcony is a strip in front of them |
| 8 | Theatre | `program.ts`, `engine.ts` | The audience cannot see the screen; one door; windows in the auditorium; seat count is only area ÷ 8 | The screen was a separate room behind a solid wall | Open stage front, seat rows with aisles, wheelchair spaces, a second exit, no windows, seats counted from the rows |
| 9 | Geometry | `convert.ts`, `viewer3d.ts` | Balconies and terraces are closed rooms, or have no floor in 3D and their furniture floats | Upstairs outdoor areas were skipped by the 3D floor builder | Open areas with a floor and railing in both views |
| 10 | Geometry | `engine.ts` | A door over a window | Windows were placed without looking at other doors in the same wall | Windows keep clear of every opening |
| 11 | 2D | `FloorPlan.tsx` | The plan preview shows other furniture, stairs and doors than the editor and 3D | It drew its own decoration from room names | It draws the same document and the same symbols |
| 12 | 2D and 3D | `render.ts`, `viewer3d.ts` | Different chair sizes and counts; trees only in 3D | Each view had its own copy of the rules | Shared functions for chairs, trees and railings |
| 13 | Editing | `ops.ts`, `ui.ts` | Resizing a room leaves furniture outside or in a wall, and nothing says so | Furniture was not re-checked | Furniture is kept inside a resized room; a design check lists errors, warnings and suggestions |

## No rewrite needed

The document format, the wall geometry (`floorWalls`), the stairs, the editor and the 3D engine are sound, and 2D and 3D already
read the same document. The repair corrects the room arrangement, the furniture placement and the parts that bypass the document.
Saved designs open unchanged.
