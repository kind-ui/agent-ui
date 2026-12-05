# CI

## What runs when

`ci.yml` runs on pull requests into `main` (not drafts), on pushes to `main`, and by hand. `scripts/ci-changes.mjs` reads the diff and picks the jobs. A change to `.github/` or to that script runs everything, and so does a diff it can't read.

| Job | Runs when | Pull request | Push to `main` |
| --- | --- | --- | --- |
| Changes | always | ✓ | ✓ |
| Fast (`audit`, `check:fast`) | anything but prose changed | ✓ | ✓ |
| Packed (`check:packed`) | anything but prose changed | ✓ | ✓ |
| Docs (`build:docs`, `check:docs`) | `apps/docs/`, Markdown, or the lockfile changed | ✓ | – |
| Browser (Chromium, 2 shards, affected specs only) | sources, fixtures, browser tests, or the lockfile changed | ✓ | – |
| Check | always: the one required status, where a skipped job passes | ✓ | ✓ |

Stacked layers target another layer's branch, not `main`, so they run no CI. Run `npm run check` before you push them.

`version.yml` and `release.yml` run only by hand (`workflow_dispatch`): Version opens the version PR, and Release publishes once a maintainer approves the `npm-release` environment.

Locally, `simple-git-hooks` runs `npm run check:fast` before every push (`SKIP_SIMPLE_GIT_HOOKS=1 git push` skips it). `npm run lint:workflows` runs zizmor and actionlint over `.github/` and needs [uv](https://docs.astral.sh/uv/).

## Rules

- No `schedule` triggers, and no bots: no Renovate, Dependabot or auto-merge.
- No AI or LLM in Actions, and no polling of third-party APIs.
- Browser tests run in Chromium only, in 2 shards at most.
- Every job sets `timeout-minutes`, at most 25 in `ci.yml`.
- Actions are pinned by SHA, checkouts set `persist-credentials: false`, and workflows grant `contents: read` at the top and write only per job.
- Add no workflows. Change these ones only in small pull requests, after `npm run lint:workflows` passes.

## Weekly check, for the maintainer

Once a week, open **Settings → Billing → Usage**, filter by Actions, and check the minutes `kind-ui/agent-ui` used. Each push to a pull request runs at most 7 jobs, and the merge into `main` runs 4, so a pull request with one push costs about 10 jobs. If it costs much more, check the runs list for repeated or stuck runs.
