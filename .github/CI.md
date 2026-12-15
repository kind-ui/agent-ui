# CI

## What runs when

`ci.yml` runs on pull requests into `main` (not drafts), on pushes to `main`, and by hand. `scripts/ci-changes.mjs` reads the diff and picks the jobs. A change to `.github/` or to that script runs everything, and so does a diff it can't read.

| Job | Runs when | Pull request | Push to `main` |
| --- | --- | --- | --- |
| Changes | always | ✓ | ✓ |
| Fast (`audit`, `check:fast`) | anything but prose changed | ✓ | ✓ |
| Packed (`check:packed`) | anything but prose changed | ✓ | ✓ |
| Docs (`build:docs`, `check:docs`) | `apps/docs/`, Markdown, or the lockfile changed | ✓ | – |
| Browser (Chromium, React only, 1 or 2 shards) | sources, fixtures, browser tests, or the lockfile changed | ✓ | – |
| Check | always: the one required status, where a skipped job passes | ✓ | ✓ |

### Browser

CI never runs the full browser matrix. `node scripts/affected-specs.mjs --ci` (in the Changes job) picks one of:

- **Affected:** the `tests/browser/wave-<n>/` specs the diff reaches, in the `wave-<n>-react` projects only (`KIND_LAYERS=react`). One shard up to 150 tests, two up to 300.
- **Smoke:** for a change of unknown reach (the lockfile, root config, `.github/`, a diff it can't read, a manual run) or more than 300 affected tests: Composer, Conversation, Message, Tool, Confirmation and AI SDK Chat in React, plus Vue's parity pages for the same components. One shard. When it replaces the affected specs, the log lists them so you can run them locally.
- **None:** docs, tooling and other files no spec reaches.

A shard takes about 10 minutes at most, setup included; `timeout-minutes: 20` is only a guard. Web, StrictMode, Vue, Svelte and Solid, `parity.spec.ts` and `hydration.spec.ts` in full, run locally: run `npm run check` (or `npm run test:browser`) before a release.

Stacked layers target another layer's branch, not `main`, so they run no CI. Run `npm run check` before you push them.

`version.yml` and `release.yml` run only by hand (`workflow_dispatch`): Version opens the version PR, and Release publishes once a maintainer approves the `npm-release` environment.

Locally, `simple-git-hooks` runs `npm run check:fast` before every push (`SKIP_SIMPLE_GIT_HOOKS=1 git push` skips it). `npm run lint:workflows` runs zizmor and actionlint over `.github/` and needs [uv](https://docs.astral.sh/uv/).

## Rules

- No `schedule` triggers, and no bots but Dependabot: no Renovate or auto-merge.
- Dependabot (`dependabot.yml`) runs weekly with grouped updates and never auto-merges; its pull requests go through normal CI and a review before merging.
- No AI or LLM in Actions, and no polling of third-party APIs.
- Browser tests run in Chromium only, in 2 shards at most, and never the full suite (see "Browser").
- Every job sets `timeout-minutes`, at most 20 in `ci.yml`.
- Actions are pinned by SHA, checkouts set `persist-credentials: false`, and workflows grant `contents: read` at the top and write only per job.
- Add no workflows. Change these ones only in small pull requests, after `npm run lint:workflows` passes.

## Weekly check, for the maintainer

Once a week, open **Settings → Billing → Usage**, filter by Actions, and check the minutes `kind-ui/agent-ui` used. Each push to a pull request runs at most 7 jobs (usually 6: smoke runs one browser shard), and the merge into `main` runs 4, so a pull request with one push costs about 10 jobs. If it costs much more, check the runs list for repeated or stuck runs.
