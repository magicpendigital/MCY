# QA regression notes 19/12/2026 (Windows, Node 26, Edge channel, 4 cores)

## 1. Playwright "failed in one invocation, passed alone" (measure-consent + chut-text-box)
- Not reproduced at the default worker count: two consecutive runs of both files, 9 passed / 13 skipped (33.6 s, 36.2 s); also green with `--timeout=90000` and with a cold `node_modules/.vite`.
- Reproduced by oversubscribing the 4 cores (`--workers=6 --repeat-each=3`): the failures are always the FIRST test a fresh worker runs (`measure-consent` "build gate closed", `chut-text-box:99`), each timing out at 20 s in `page.goto` or the next wait. The same test takes 3.4 s alone. A probe page load is 230 requests / 1.1 s alone.
- Root cause: CPU contention (new Edge process plus ~230 unbundled Vite module requests per worker, in parallel with other agents), not state leaking between tests: the specs use a fresh context, `addInitScript` storage and their own routes; no shared port or storage. A Vite warm-up in `globalSetup` was tried and did NOT change the failure count, so it was reverted. No code change; use the default workers or `--workers=2` on a loaded machine, and `--timeout=90000` on cold start (already in AGENTS.md).

## 2. Carousel momentum (`tests/mobile-runtime.spec.ts`) - reproduced and fixed in the test
- Reproduced under `--workers=4 --repeat-each=8` (1-2 failures in 16).
- Cause A: `Carousel` (src/mobile/Carousel.tsx:159-160, 213-216) takes the release velocity from pointer samples stamped by `performance.now()` inside a 100 ms window; when the 8 ms waits between `mouse.move` calls stretch past the window, one sample is left and velocity is 0. Cause B: leftover momentum frames moved the content between `scrollLeft = 0` and the edge press, so `data-overscroll` stayed 0.
- Fix (test only, assertions unchanged): a virtual sample clock advancing 8 ms per pointer event during the drag, and wait until `scrollLeft` is still for 6 frames before the edge check. After the fix 4 x (16 tests, 4 workers) = 64/64 passed, full file 8/8.

## 3. `test:chut-intent` "sometimes red under load"
- Not reproduced: 6 concurrent `node --test` runs of both files, 29 pass / 0 fail each. The only wall-clock assertions are `RUNAWAY_MS = 10_000` bounds in `tests/chut-intent-parser.test.mjs:101-114,210-216`; they are loose enough that a loaded 4-core box did not trip them. The earlier red on `main` (18/12) was the deterministic mirror comment, a different cause (fixed by A1 per PLAN). Unexplained if it recurs: capture the failing assertion text.

## 4. The four red rehearsals (PGlite 0.6.3 installed outside the repo, `MCY_PGLITE_MODULE_PATH`)
All four were reproduced, all four were test drift, none a migration or product defect. After the test edits each PASSES (collaboration 1/1, control-plane 10/10, course-group 3/3, course-guidance 4/4).
- `teacher-control-plane`: the first case compared the WHOLE migrations folder with the chain it replays (ends 20261128190142); every later migration made it fail. Fix: compare only files at or before that horizon (later ones have their own rehearsals).
- `teacher-course-group` and `teacher-course-guidance`: they expected byline "Fictional teacher T". Since `ce4b39e` (Owner 3/12) `buildManifest` publishes a teacher name only with a verified public page (supabase/functions/_shared/contentPublication.ts:90); these chains stop before teacher pages, so null is the correct current result. Expectation changed to null with the reason; the shown-byline case stays covered by `tests/content-publication.test.mjs` and `tests/teacher-profile-rehearsal.cjs`.
- `teacher-collaboration`: replays every migration in the folder, including the local-only `20261003031137_limit_my_consent_events.sql`, which `20261205111434_ai_free_tier_test_consent.sql` refuses (errcode 55000, "this chain is not supported"). Fix: skip that file, exactly as `teacher-control-plane` already does with `notOnStaging`.
- Not touched: `ai-free-text-consent-rehearsal` TIMEOUT after 5/5 sub-tests (baseline receipt); not investigated in this pass.
