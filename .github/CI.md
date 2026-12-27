# CI

## What runs when

`ci.yml` runs on pull requests into `main` (not drafts), on pushes to `main`, and by hand. `scripts/ci-changes.mjs` reads the diff and picks the jobs. A change to `.github/` or to that script runs everything, and so does a diff it can't read.

| Job | Runs when | Pull request | Push to `main` |
| --- | --- | --- | --- |
| Changes | always | ✓ | ✓ |
| Fast (`audit`, `check:fast`) | anything but prose changed | ✓ | ✓ |
| Packed (`check:packed`) | anything but prose changed | ✓ | ✓ |
| Docs (`build:docs`, `check:docs`) | `apps/docs/`, Markdown, or the lockfile changed | ✓ | – |
| Browser (Chromium, React only, 1 or 2 shards) | sources, fixtures, browser tests, or the lockfile changed; not on a release PR | ✓ | – |
| Full (Chromium, every layer, 22 shards) and Full report | release PRs only (see "Release PRs") | ✓ | – |
| Check | always: the one required status, where a skipped job passes | ✓ | ✓ |

### Browser

CI never runs the full browser matrix. `node scripts/affected-specs.mjs --ci` (in the Changes job) picks one of:

- **Affected:** the `tests/browser/wave-<n>/` specs the diff reaches, in the `wave-<n>-react` projects only (`KIND_LAYERS=react`). One shard up to 150 tests, two up to 300.
- **Smoke:** for a change of unknown reach (the lockfile, root config, `.github/`, a diff it can't read, a manual run) or more than 300 affected tests: Composer, Conversation, Message, Tool, Confirmation and AI SDK Chat in React, plus Vue's parity pages for the same components. One shard. When it replaces the affected specs, the log lists them so you can run them locally.
- **None:** docs, tooling and other files no spec reaches.

A shard takes about 10 minutes at most, setup included; `timeout-minutes: 20` is only a guard. Web, StrictMode, Vue, Svelte and Solid, `parity.spec.ts` and `hydration.spec.ts` in full run only on a release PR.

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

### Release PRs

A release PR is a pull request whose diff changes the `version` in `packages/agent-ui/package.json`: `scripts/ci-changes.mjs` compares it at the base and at the merge commit and outputs `release=true`. Only a release changes that version (the Changesets version PR, or one made by hand), whatever its branch is called, and it's read from the diff, not from a label, so it adds no trigger and no run. On a release PR, CI runs every stage of `npm run check`: Fast (`check:fast`), Packed (`check:packed`), Docs (`build:docs`, `check:docs`) and, in place of Browser, the full browser suite:

- **Full:** 22 jobs, each `npm run test:browser -- --project=<projects> --shard=<n>/<of> --reporter=blob,github` with `KIND_LAYERS` set to one layer: React (`wave-*-react`, 3 shards), React StrictMode (`wave-*-react-strict`, 3), Web (3), Vue, Svelte and Solid (`wave-*`, 3, 3 and 4) and their `root-*` projects (`parity.spec.ts` and `hydration.spec.ts`, one shard each). `fullyParallel` is on, so Playwright splits a project by test, not by file: split by file, a shard could get one heavy spec or none. It still splits by count, not time, so the root projects, whose tests take under a second, have shards of their own rather than sharing a wave's. Each shard takes about 8 to 14 minutes, setup included. Shards don't stop each other (`fail-fast: false`), and each uploads its blob report (kept 1 day) and, when it fails, its traces (7 days). The Playwright action caches the `.deb` packages `install-deps` downloads, keyed by runner image and Playwright version, since a slow Ubuntu mirror once took 12 minutes of a shard's 20.
- **Full report:** merges every shard's blob report with `npx playwright merge-reports` and uploads the HTML report as `playwright-report` (kept 7 days), failed shards included.

Check fails when any Full shard fails; on other pull requests the Full jobs are skipped, which passes. A release PR runs 28 jobs per push (Changes, Fast, Packed, Docs, 22 Full shards, Full report and Check) and takes about 15 to 20 minutes. A Changesets version PR is a draft, so it runs CI once it's marked ready for review. To run one layer's shard locally, use the same command, for example `KIND_LAYERS=vue npm run test:browser -- --project="wave-*" --shard=1/3`.

Stacked layers target another layer's branch, not `main`, so they run no CI. Run `npm run check` before you push them.

`version.yml` and `release.yml` run only by hand (`workflow_dispatch`): Version opens the version PR, and Release publishes once a maintainer approves the `npm-release` environment.

Locally, `simple-git-hooks` runs `npm run check:fast` before every push (`SKIP_SIMPLE_GIT_HOOKS=1 git push` skips it). `npm run lint:workflows` runs zizmor and actionlint over `.github/` and needs [uv](https://docs.astral.sh/uv/).

## Rules

- No `schedule` triggers, and no bots but Dependabot: no Renovate or auto-merge.
- Dependabot (`dependabot.yml`) runs weekly with grouped updates and never auto-merges; its pull requests go through normal CI and a review before merging.
- No AI or LLM in Actions, and no polling of third-party APIs.
- Browser tests run in Chromium only, in 2 shards at most, and the full suite only on a release PR (see "Release PRs").
- Every job sets `timeout-minutes`, at most 20 in `ci.yml`.
- Actions are pinned by SHA, checkouts set `persist-credentials: false`, and workflows grant `contents: read` at the top and write only per job.
- Add no workflows. Change these ones only in small pull requests, after `npm run lint:workflows` passes.

## Weekly check, for the maintainer

Once a week, open **Settings → Billing → Usage**, filter by Actions, and check the minutes `kind-ui/agent-ui` used. Each push to a pull request runs at most 7 jobs (28 on a release PR) (usually 6: smoke runs one browser shard), and the merge into `main` runs 4, so a pull request with one push costs about 10 jobs. If it costs much more, check the runs list for repeated or stuck runs.
