# Layout solver

Finds a better layout of the same rooms for the Home Planner, with Google OR-Tools CP-SAT. It runs on this computer: no outside service, no keys, no cost. The planner's own generator (`frontend/buyer/src/planner/engine.ts`) stays the fallback for every home.

## Setting up

Windows: `powershell -ExecutionPolicy Bypass -File setup.ps1` makes a private Python in `.python` (git-ignored). Elsewhere: Python 3.13 and `python3 -m venv .python && .python/bin/pip install -r requirements.txt`.

During development the server finds `.python` here, or the one in `experiments/ortools-layout`, by itself. In production the search is off until `LAYOUT_SOLVER_ENABLED=true`. The settings are at the top of `backend/src/lib/layout-solver.ts`.

## How it is connected

1. `planner/solver/request.ts` turns the plot and the planner's rooms into a `SolveRequest` and up to four of the planner's layouts to begin from.
2. `POST /api/buyer/layout` (signed in, limited per person) checks it and runs `solve.py` through `backend/src/lib/layout-solver.ts`.
3. `planner/solver/plan.ts` draws the answer as a `Plan` and checks it again with `checkLayout` and `validateDoc`. Anything that breaks a rule is dropped.
4. `planner/solver/improve.ts` compares it with the present layout. Every other outcome keeps the planner's layout and says why.
5. A layout the person chooses is kept as rectangles in `PlanInput.solved`. `planToDoc` furnishes it for the 2D editor and the 3D view, as it does every other plan.

## Homes of several floors

A search from nothing does not finish for 17 to 30 rooms, so these homes always begin from one of the planner's layouts:

1. `from_start` loads the layout. If it breaks a rule, a few repaired versions are tried, then the next layout.
2. `line_up` moves walls only: every room keeps its neighbours, and the stairs and lift keep one place on all floors. This is a small model, so it is quick.
3. `over_lines` plans an upper floor again on the wall lines of the floor below, until at least `MIN_ALIGN` % of the upper walls stand over walls.
4. `trade_places` lets rooms of one floor swap places without moving a wall.
5. `improve` uses what is left of the time. Above `MANY_ROOMS` rooms the wider `explore` step is left out.

None of these steps relaxes a hard rule in the answer: `check.py` looks at every answer, and the app checks it again. Up to two cars and one lift are supported.

Quick checks of these steps, from this folder: `.python/python.exe -m unittest test_solve` (any Python with OR-Tools will do).

## Changing the rules

| What | Where |
|---|---|
| Which building types use the solver, stand-ins for rooms such as a gym, typical sizes, neighbours | `frontend/buyer/src/planner/solver/rules.ts` |
| Smallest room sizes, Vastu zones, the main door | `frontend/shared/room-rules.ts` |
| Limits on floors, cars and rooms | `frontend/shared/layout-solver-rules.ts` |
| Request and answer | `frontend/shared/layout-contract.ts` |

`solve.py` and `check.py` were copied from `experiments/ortools-layout/solver`, where the evaluation is. Until that is finished, make changes in both.

Planning aid only: this says nothing about structure or local building rules.
