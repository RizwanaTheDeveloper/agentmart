# Work report — 23 December 2026

## Product cleanup and Airaa

1. Removed WhatsApp links and contact options from the buyer product, legal copy, FAQs, translations and the bundled vendor tool. The supplied work notes record 144 removed translation lines. A fresh case-insensitive search of the working tree found no matches for the service name, short-link domain or API domain (lockfiles excluded).
2. Changed Airaa chat generation to Gemini only. The chat service no longer tries OpenRouter or Hugging Face. This is a statement about Airaa chat: it does not establish that every AI-powered product feature uses Gemini exclusively.
3. Kept deterministic property matching for listing cards while Gemini writes conversational replies. Search results remain tied to published listing data.
4. Removed locally written conversational replies from the buyer assistant and Seller Studio follow-ups, including questions such as “is it safe?” and “what is the rate?”. This addresses the unrelated records response described in the supplied notes.
5. Added an explicit temporary-failure reply when Gemini cannot answer, including missing credentials, unavailable service and exhausted limits.
6. Preserved privacy coverage: the API tests check that phone numbers and email addresses are removed from model conversation inputs and private listing fields stay out of buyer results.
7. Persisted cleared chat conversations with status `deleted`, with an API regression check confirming the stored status.
8. Expanded property buying and selling FAQs and reference knowledge. The supplied notes record three restored knowledge files. The knowledge tests verify retrieval, source metadata, whole-word matching and excerpt limits; they do not independently establish current legal accuracy.
9. Isolated chat test addresses so ordinary tests do not consume the same daily allowance. A separate test deliberately uses one address to verify its limit.
10. Added a live Gemini evaluation script that reads the server credential without printing it. The supplied prior live evaluation found EMI calculation and off-topic-answer failures. Those findings remain open; mocked API tests do not resolve them.

## Search experiment

11. Built and evaluated Chroma vector search, according to the supplied work notes: 32/40 questions (80%) versus 30/40 (75%) for keyword search.
12. Recorded the evaluation limitation: tuning used the evaluation questions, so the five-percentage-point difference is not an independent estimate of improvement.
13. Removed the experiment when requested. The notes say deleted commits remain recoverable; recovery was not performed in this verification pass.

## Buyer and seller experience

14. Improved maps and page transitions, and updated settings, saved properties, planner and calculator pages.
15. Added a seller account menu and related interface refinements.
16. Added buyer phone notifications for new properties and seller replies. Backend tests cover matching preferences, private inbox access, promotion preferences and duplicate prevention. Physical-device notification delivery remains a separate check.

## Home Planner

17. Stage 2 aligned outer walls with the buildable edge and made room dimensions consistent between generation, 2D and 3D.
18. Stage 3 added Indian room presets and checked whether the requested rooms fit before producing a layout. Unsuitable requests receive a reason instead of silent room shrinking.
19. Stage 4 introduced the constraint-based Indian house generator, replacing plot-strip sizing with room constraints and placement rules.
20. Stage 5 added furniture rotation and resizing handles, wall snapping and dimension lines in the 2D editor.
21. Stage 6 added dog-leg stairs in 2D and 3D, kitchen platforms, wet-room fittings and walk-through support.
22. Stage 7 added irregular four-sided plots, including different front and rear lengths.
23. Stage 8 added the validation matrix, saved results, screenshots and implementation report.
24. The checked-in matrix records 62 configurations: 50 fitting layouts, 12 correctly refused requests and zero failed checks. It covers plot/buildable area, room sizes, overlap, wall connectivity, doors/windows, 2D/3D consistency and save/reload. See `home-planner/validation-results.md` for individual cases.
25. Planner output remains a concept layout; the existing planner report does not claim local building approval compliance.

## Commit register

The following commits are present in the current branch history. File and line counts below reproduce the supplied work notes, rather than adding overlapping commit totals.

| Commit | Work | Reported change size |
|---|---|---|
| `769cf55` | Store cleared Airaa chats as deleted | 5 files; +51 / −1 |
| `0111041` | Property buying/selling FAQs, guides and source knowledge | 5 files; +32,540 / −1 |
| `2e64ed4` | Maps, transitions, buyer pages and seller account menu | 56 files; +671 / −187 |
| `959c0e3` | Buyer phone notifications | 1 file; +49 |
| `18801dd` | Planner stage 2: walls and consistent sizes | 9 files; +203 / −31 |
| `c126840` | Planner stage 3: presets and fit checks | 6 files; +300 / −19 |
| `9f3cedb` | Planner stage 4: constraint-based generation | 7 files; +721 / −206 |
| `513ad4a` | Planner stage 5: furniture editing and dimensions | 8 files; +197 / −18 |
| `aac5ca2` | Planner stage 6: stairs, fittings and walk-through | 10 files; +698 / −45 |
| `b970300` | Planner stage 7: irregular plots | 12 files; +352 / −42 |
| `68f565a` | Merge `rizwana/latest` into `praveen` | Integration commit |
| `1f84eb3` | Planner stage 8: validation and report | 17 files; +505 |

## Fresh verification

Checks apply to the current working tree, including existing uncommitted changes. They are not evidence that those changes have been committed or deployed.

| Check | Result |
|---|---|
| Backend API and chatbot suite | PASS — 58 tests |
| Knowledge retrieval suite | PASS — 20 tests |
| Combined backend tests | PASS — 78 tests, zero failures |
| Backend TypeScript | PASS |
| Seller TypeScript | PASS |
| Seller Expo TypeScript | PASS |
| Buyer TypeScript | FAIL — missing `expo-sharing` module/type declarations in `src/planner/share.ts:34` |
| Buyer lint | FAIL — 3 errors, 20 warnings: missing sharing module, impure render-time clock access and declaration ordering in SellerView |
| Seller lint | FAIL — 119 errors, 28 warnings, including explicit `any` types across application files |
| Planner test suite | PASS — 63 tests, including the 62-configuration validation matrix |
| Whitespace/diff checks | PASS — `git diff --check` |
| Removed-service search | PASS — no product matches found |
| Live Gemini answer quality | Prior reported failures remain open; not rerun |
| Interactive buyer/seller and device smoke tests | Not run in this verification pass |

The default Node test runner could not spawn test processes in this Windows sandbox (`EPERM`). Backend and planner suites passed using the same test files and assertions with `--experimental-test-isolation=none`. No assertions were weakened or skipped. Total verified tests: 141 passed, zero failed. This total does not make the failing lint and buyer type checks pass.

## Outstanding work points

26. Restore the declared Expo sharing dependency in the installed frontend dependency tree and verify native sharing on a compatible build.
27. Fix the buyer SellerView hook purity and declaration-order lint errors, then address its remaining warnings.
28. Resolve Seller Studio lint errors with appropriate types and code corrections; retain lint rules and validation assertions.
29. Rerun the full frontend check chain after these fixes, then build and smoke-test buyer and seller applications.
30. Run an independent Gemini evaluation covering exact EMI expected values, off-topic boundaries and multi-turn follow-ups. A keyword occurring in a reply is insufficient evidence of answer correctness.
31. Verify notification delivery on devices and review the known live Gemini failures before claiming release readiness.
