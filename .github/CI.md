# CI

## What runs when

`ci.yml` runs on pull requests into `main` (not drafts), on pushes to `main`, and by hand. `scripts/ci-changes.mjs` reads the diff and picks the jobs. Non-Markdown changes to `.github/` or edits to that script trigger the same checks as an unreadable diff, subject to the event rules below.

| Job | Runs when | Pull request | Push to `main` |
| --- | --- | --- | --- |
| Changes | always | ✓ | ✓ |
| Browser plan (`affected-specs.mjs --ci`, cache priming) | Browser or Full runs; Fast, Packed and Docs don't wait for it | ✓ | – |
| Fast (`audit`, `check:fast` with `KIND_CHECK_JOBS=3`, so its typechecks run three at a time) | anything but prose changed | ✓ | ✓ |
| Packed (`check:packed`) | anything but prose changed | ✓ | ✓ |
| Docs (`build:docs`, `check:docs`) | `apps/docs/`, Markdown, or the lockfile changed | ✓ | – |
| Browser (Chromium, every affected layer) | sources, fixtures, browser tests, or the lockfile changed; skipped for a full run | ✓ | – |
| Full (Chromium, every layer, 22 shards) and Full report | release PRs or a manual run with `full-browser` enabled | ✓ | – |
| Check | always: the one required status, where a skipped job passes | ✓ | ✓ |

Each `run-checks.mjs` invocation runs only its first explicit package build. Standalone checks still build when they need to, and `npm pack` still runs the package's `prepack` build.

### Bundle size

Packed runs `npm run check:size`. It checks minified gzip sizes for each package entry, selected standalone `./core` exports, and budgeted lazy chunks. It also checks the actual eager and total sizes of the full `./core` bundle. Those two caps use fixed baselines plus the explicit adjustments in the affected component files under `scripts/size-budgets/core/`. A standalone or lazy cap increase does not automatically raise either aggregate cap. For intentional overages, follow the [budget update workflow](../AGENTS.md#bundle-size-budgets).

### Browser

CI is the browser gate. `node scripts/affected-specs.mjs --ci` (in the Browser plan job) picks one of:

- **Affected:** the specs the diff reaches, in React, React StrictMode, Web, Vue, Svelte and Solid wherever their Playwright projects list the spec. Each wave group gets one shard up to 150 tests or two up to 300. When affected, `parity.spec.ts` and `hydration.spec.ts` run in separate root jobs for Vue, Svelte and Solid.
- **Smoke:** for unknown reach (a lockfile, browser config, CI workflow, or unreadable diff), a default manual run, or an affected plan that exceeds the cap. Each wave group runs one case each for Composer, Conversation, Message, Tool, Confirmation and AI SDK Chat, and each root group runs one parity and one hydration case per component: nine jobs in all. Browser plan lists any affected specs that smoke replaced.
- **None:** docs-only and Markdown-only diffs, or tooling and other files no browser spec reaches. These path filters run inside Changes so the required `Check` still reports on docs PRs.

Ordinary PRs cap browser work at ten jobs: six wave groups plus three shorter root groups, with room for an extra shard when all nine groups are affected. The 150-test wave split targets about 10 minutes including setup; the 20-minute timeout is a guard, not a runtime estimate. If any wave group exceeds 300 tests or the matrix needs more than ten jobs, run smoke instead of the full suite. Browser plan primes the npm and Chromium caches before shards start, including on a cache miss. Every job's setup restores `node_modules` saved by the last push to `main` with the same lockfile and `.nvmrc`, and runs `npm ci` only without one; pull requests never save it, and release and version jobs never read it. Shards restore those caches rather than downloading Chromium independently; system packages are cached by runner image and Playwright version.

#### Cold-render budget

The heavy-thread budget is a separate production Chromium run. It mounts the latest of 11 turns, each with tools, terminal output, a diff and Markdown, then scrolls to the first turn. Build the fixtures and run it from the repository root:

```sh
(
  for layer in react web vue svelte solid; do
    npx vite build --config "packages/agent-ui/tests/fixtures/$layer/vite.config.mjs" \
      --outDir "$PWD/artifacts/cold-render/$layer" --emptyOutDir --sourcemap || exit 1
  done
) && KIND_COLD_RENDER=1 npx playwright test tests/browser/wave-1/budgets.spec.ts --workers=2
```

The test caps Chromium's style recalculation work at mount and on first scroll, counting repeat visits to the same element. Frame timings are diagnostic only. Set `KIND_COLD_TRACE=1` to save a source-map-ready profile in the test's output directory. This runs separately from the development browser checks.

The baseline's largest cost was style recalculation forced by UI SDK Scroll Area geometry reads. On React, first scroll spent about 7.4 s recalculating style and 0.4 s laying out; cold module evaluation was about 0.06 s. Making Kind's layout variables non-inheriting did not reduce style work. Hiding closed panels with `display: none` saved only 6–8% of style visits in React and Web Components and broke native Find, so neither experiment ships. A dependency-side change should batch geometry reads and writes and avoid measuring undisplayed areas. The fixture does not enable optional syntax highlighting.

### Full browser suite

To run the full suite on demand, open **Actions → CI → Run workflow**, select the branch and enable `full-browser`. A manual run without that option runs smoke.

A release PR is a pull request whose diff changes the `version` in `packages/agent-ui/package.json`: `scripts/ci-changes.mjs` compares it at the base and at the merge commit and outputs `release=true`. Only a release changes that version (the Changesets version PR, or one made by hand), whatever its branch is called, and it's read from the diff, not from a label, so it adds no trigger and no run. On a release PR, CI runs every stage of `npm run check`: Fast (`check:fast`), Packed (`check:packed`), Docs (`build:docs`, `check:docs`) and, in place of Browser, the full browser suite:

- **Full:** 22 jobs, each `npm run test:browser -- --project=<projects> --shard=<n>/<of> --grep-invert=@timing --reporter=blob,github` with `KIND_LAYERS` set to one layer: React (`wave-*-react`, 3 shards), React StrictMode (`wave-*-react-strict`, 3), Web (3), Vue, Svelte and Solid (`wave-*`, 3, 3 and 4) and their `root-*` projects (`parity.spec.ts` and `hydration.spec.ts`, one shard each). `fullyParallel` is on, so Playwright splits a project by test, not by file: split by file, a shard could get one heavy spec or none. It still splits by count, not time, so the root projects, whose tests take under a second, have shards of their own rather than sharing a wave's. Each shard takes about 8 to 14 minutes, setup included. Tests tagged `@timing` (`timing-budgets.spec.ts`) measure wall-clock time, which the shard's second worker stretches, so each layer's first shard runs them afterwards with one worker; they aren't in the merged report. Shards don't stop each other (`fail-fast: false`), and each uploads its blob report (kept 1 day) and, when it fails, its traces (7 days). The Playwright action caches the `.deb` packages `install-deps` downloads, keyed by runner image and Playwright version, since a slow Ubuntu mirror once took 12 minutes of a shard's 20.
- **Full report:** merges every shard's blob report with `npx playwright merge-reports` and uploads the HTML report as `playwright-report` (kept 7 days), failed shards included.

Check fails when any browser shard fails. A full CI run has 29 jobs (Changes, Browser plan, Fast, Packed, Docs, 22 Full shards, Full report and Check) and takes about 15 to 20 minutes. A Changesets version PR is a draft, so it runs CI once it's marked ready for review.

Stacked layers target another layer's branch, not `main`, so they don't trigger PR CI. Dispatch CI on the layer branch when you need browser results before retargeting to `main`.

`version.yml` and `release.yml` run only by hand (`workflow_dispatch`): Version opens the version PR, and Release publishes once a maintainer approves the `npm-release` environment.

### Before pushing

Run `npm run check:fast` and the targeted browser specs across React, Web, Vue, Svelte and Solid wherever those specs are listed. Leave `KIND_LAYERS` unset to include all five. Skip local browser tests if the change reaches no browser spec. Run the full suite only in CI, on a release PR or via `workflow_dispatch` with `full-browser` enabled.

CI passes its `--project` glob as `KIND_FIXTURE_PROJECT` so only the selected projects' fixture servers start. Root parity also starts React's development server. Root hydration warms every SSR fixture; wave jobs warm client pages and only the SSR pages listed in `tests/browser/warm-up.ts`. Add any new wave fixture that navigates to `?ssr` there. Without the CI setting, local runs still warm every configured server and SSR page; the cold-render benchmark skips warm-up.

The pre-push hook runs `npm run check:fast`, not browser tests. For workflow changes, also run `npm run lint:workflows` (zizmor and actionlint; requires [uv](https://docs.astral.sh/uv/)).

For local diagnosis, `npm run test:browser` counts the selection before launching browsers, refuses more than 250 tests, and allows only one guarded run across linked worktrees. It defaults to two workers; `--workers` overrides that default. Use `npm run test:browser -- --list` to see the selection without starting fixture servers or taking the lock.

Use `--grep` or a file filter instead of `test.only`, since Playwright's list mode doesn't apply focus before sharding. For an intentional exception (including UI mode), set `KIND_BROWSER_UNGUARDED=1` or call `npx playwright test` directly. Both skip all safeguards, including the worker default. CI and the cold-render command above are unchanged. If a forced termination leaves a lock, read the PID and worktree from the printed lock file and remove it only after confirming the run and its child processes have stopped.

When iterating on one local spec, set `KIND_WARMUP=0` to avoid preloading unrelated fixture pages:

```sh
KIND_WARMUP=0 KIND_LAYERS=solid npm run test:browser -- tests/browser/wave-1/indicators.spec.ts --project=wave-1-solid
```

The first test then pays for its own cold fixture load. If it times out loading the page, rerun with warm-up enabled. CI always retains warm-up on standard browser runs.

## Rules

- No `schedule` triggers, and no bots but Dependabot: no Renovate or auto-merge.
- Dependabot (`dependabot.yml`) runs weekly with grouped updates and never auto-merges; its pull requests go through normal CI and a review before merging.
- No AI or LLM in Actions, and no polling of third-party APIs.
- PR runs cancel stale work via `concurrency` and `cancel-in-progress`. There are no workflow-level auto-retry loops; Playwright keeps its existing limit of two CI retries per test.
- CI browser tests run in Chromium only.
- Every job sets `timeout-minutes`, at most 20 in `ci.yml`.
- Actions are pinned by SHA, checkouts set `persist-credentials: false`, and workflows grant `contents: read` at the top and write only per job.
- Add no workflows. Change these ones only in small pull requests, after `npm run lint:workflows` passes.

## Weekly check, for the maintainer

Once a week, open **Settings → Billing → Usage**, filter by Actions, and check the minutes `kind-ui/agent-ui` used. Smoke adds nine browser jobs, and other ordinary PR runs add at most ten. Check the runs list for repeated or stuck runs.
