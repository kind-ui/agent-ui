# CI

## What runs when

`ci.yml` runs on pull requests into `main` (not drafts), on pushes to `main`, and by hand. `scripts/ci-changes.mjs` reads the diff and picks the jobs. A change to `.github/` or to that script runs everything, and so does a diff it can't read.

| Job | Runs when | Pull request | Push to `main` |
| --- | --- | --- | --- |
| Changes | always | ✓ | ✓ |
| Fast (`audit`, `check:fast`) | anything but prose changed | ✓ | ✓ |
| Packed (`check:packed`) | anything but prose changed | ✓ | ✓ |
| Docs (`build:docs`, `check:docs`) | `apps/docs/`, Markdown, or the lockfile changed | ✓ | – |
| Browser (Chromium, every affected layer) | sources, fixtures, browser tests, or the lockfile changed; skipped for a full run | ✓ | – |
| Full (Chromium, every layer, 22 shards) and Full report | release PRs or a manual run with `full-browser` enabled | ✓ | – |
| Check | always: the one required status, where a skipped job passes | ✓ | ✓ |

### Browser

CI is the browser gate. `node scripts/affected-specs.mjs --ci` (in the Changes job) picks one of:

- **Affected:** the specs the diff reaches, in React, React StrictMode, Web, Vue, Svelte and Solid wherever their Playwright projects list the spec. Each wave group gets one shard up to 150 tests or two up to 300. When affected, `parity.spec.ts` and `hydration.spec.ts` run in separate root jobs for Vue, Svelte and Solid.
- **Smoke:** for a change of unknown reach (the lockfile, root config, `.github/`, a diff it can't read), a default manual run, or more than 300 affected tests in any wave group. Composer, Conversation, Message, Tool, Confirmation and AI SDK Chat run in every layer, including React StrictMode, with parity and hydration for the same components in Vue, Svelte and Solid. The Changes log lists any affected specs the smoke set replaced.
- **None:** docs, tooling and other files no spec reaches.

Shards run in parallel and target about 10 minutes including setup. The 20-minute timeout is a guard, not a runtime estimate.

### Full browser suite

To run the full suite on demand, open **Actions → CI → Run workflow**, select the branch and enable `full-browser`. A manual run without that option runs smoke.

A release PR is a pull request whose diff changes the `version` in `packages/agent-ui/package.json`: `scripts/ci-changes.mjs` compares it at the base and at the merge commit and outputs `release=true`. Only a release changes that version (the Changesets version PR, or one made by hand), whatever its branch is called, and it's read from the diff, not from a label, so it adds no trigger and no run. On a release PR, CI runs every stage of `npm run check`: Fast (`check:fast`), Packed (`check:packed`), Docs (`build:docs`, `check:docs`) and, in place of Browser, the full browser suite:

- **Full:** 22 jobs, each `npm run test:browser -- --project=<projects> --shard=<n>/<of> --reporter=blob,github` with `KIND_LAYERS` set to one layer: React (`wave-*-react`, 3 shards), React StrictMode (`wave-*-react-strict`, 3), Web (3), Vue, Svelte and Solid (`wave-*`, 3, 3 and 4) and their `root-*` projects (`parity.spec.ts` and `hydration.spec.ts`, one shard each). `fullyParallel` is on, so Playwright splits a project by test, not by file: split by file, a shard could get one heavy spec or none. It still splits by count, not time, so the root projects, whose tests take under a second, have shards of their own rather than sharing a wave's. Each shard takes about 8 to 14 minutes, setup included. Shards don't stop each other (`fail-fast: false`), and each uploads its blob report (kept 1 day) and, when it fails, its traces (7 days). The Playwright action caches the `.deb` packages `install-deps` downloads, keyed by runner image and Playwright version, since a slow Ubuntu mirror once took 12 minutes of a shard's 20.
- **Full report:** merges every shard's blob report with `npx playwright merge-reports` and uploads the HTML report as `playwright-report` (kept 7 days), failed shards included.

Check fails when any browser shard fails. A full CI run has 28 jobs (Changes, Fast, Packed, Docs, 22 Full shards, Full report and Check) and takes about 15 to 20 minutes. A Changesets version PR is a draft, so it runs CI once it's marked ready for review.

Stacked layers target another layer's branch, not `main`, so they don't trigger PR CI. Dispatch CI on the layer branch when you need browser results before retargeting to `main`.

`version.yml` and `release.yml` run only by hand (`workflow_dispatch`): Version opens the version PR, and Release publishes once a maintainer approves the `npm-release` environment.

Locally, `simple-git-hooks` runs `npm run check:fast` before every push (`SKIP_SIMPLE_GIT_HOOKS=1 git push` skips it). `npm run lint:workflows` runs zizmor and actionlint over `.github/` and needs [uv](https://docs.astral.sh/uv/).

## Rules

- No `schedule` triggers, and no bots but Dependabot: no Renovate or auto-merge.
- Dependabot (`dependabot.yml`) runs weekly with grouped updates and never auto-merges; its pull requests go through normal CI and a review before merging.
- No AI or LLM in Actions, and no polling of third-party APIs.
- CI browser tests run in Chromium only. Run at most the one browser spec you're iterating on locally.
- Every job sets `timeout-minutes`, at most 20 in `ci.yml`.
- Actions are pinned by SHA, checkouts set `persist-credentials: false`, and workflows grant `contents: read` at the top and write only per job.
- Add no workflows. Change these ones only in small pull requests, after `npm run lint:workflows` passes.

## Weekly check, for the maintainer

Once a week, open **Settings → Billing → Usage**, filter by Actions, and check the minutes `kind-ui/agent-ui` used. Smoke adds 15 browser jobs (two shards per wave group and one per root group), while the affected run varies with the diff. Check the runs list for repeated or stuck runs.
