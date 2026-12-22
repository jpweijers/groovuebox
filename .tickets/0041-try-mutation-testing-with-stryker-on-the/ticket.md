---
id: 41
title: Try mutation testing with Stryker on the audio and domain code
status: open
created: 2026-12-22
updated: 2026-12-22
---
Coverage must be 100% (`vitest.config.ts`, enforced by `pnpm check`), but that only shows that every line ran, not that a test would notice if it broke. Mutation testing checks that: Stryker makes small breaks in the code (`<` becomes `<=`, a statement disappears) and reruns the tests. A break that no test notices has survived, and points to a weak test.

**Goal: try it out.** Find out whether Stryker works in this repo, how long it takes and whether the survivors are useful. Then decide whether to keep it, and how.

**Known so far (2026-12-22):**
- `@stryker-mutator/core` and `@stryker-mutator/vitest-runner` are at 10.2.0. The runner accepts `vitest >=2.0.0` and needs Node 22 or later; the repo has Vitest 4.1.12 and Node 26. So the version ranges fit, but nothing has been installed or run yet, also not with Vite 8.
- The normal suite is 526 tests and takes about 4 seconds.
- Six breaks made by hand, in code covered by newly added tests, were all caught. That says nothing about the older tests.

**What to do:**
- Install Stryker and add a `pnpm test:mutation` script.
- Start with one small file, such as `src/domain/sound-parameters.ts`, to see that it works. Then all of `src/audio` and `src/domain`. Leave the Vue components out: many of their mutants would be cosmetic.
- Record here: the score per file, how long a full run takes, and the number of survivors and timeouts.
- Go through the survivors and sort them: a weak or missing test, a mutant that doesn't change behaviour, or code that can go. Fix a handful of the most important ones with better tests, to see what that takes.

**Watch out for:**
- Many tests call `vi.resetModules()` and import modules again, and the state and the engine are module-level singletons. Check that Stryker still links tests to mutants correctly: a mutant reported as survived or not covered should also survive when made by hand. Check a few.
- `Bitcrusher.ts` and `tickWorker.ts` run in a worklet and a Worker, and the tests import or fake them.
- `presets.ts` is mostly data. Mutants in the grooves may only add noise; consider leaving it out.
- Stryker's temporary folder and reports must be ignored by git, oxlint, oxfmt and Vitest, and must not count towards coverage.

**Decisions for the spec:**
- Whether to keep Stryker after the trial.
- When it runs: by hand on changed files, before a release, or in CI (there is none yet). Not in the pre-commit hook: it reruns tests for every mutant.
- Whether to set a minimum score, and which. Not 100%: some mutants don't change behaviour, so no test can catch them. If there is one, just below the measured score.

**Test:**
- `pnpm test:mutation` runs to the end on `src/audio` and `src/domain`, and gives a report that lists the survivors.
- A test weakened on purpose makes a mutant survive that was caught before.
- `pnpm check` still passes, at 100% coverage and about as fast as before.

**Not in this ticket:**
- Mutation testing the Vue components and composables.
- Fixing every survivor. Follow-up tickets if there are many.
- Setting up CI.
- A smoke test in a real browser: mutation testing still uses the fake Web Audio.
