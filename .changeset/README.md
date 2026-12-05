# Changesets

Every user-facing change to `@kind-ui/agent-ui` adds a changeset: run `npm run changeset`.

Release handoff (spec §9.3):

1. A maintainer runs the Version workflow (`.github/workflows/version.yml`) by hand, which opens a draft version PR from the changesets on `main`.
2. Once the version PR merges, a maintainer runs the Release workflow (`.github/workflows/release.yml`) by hand with the `version` in the manifest and a `dist-tag`. It checks and packs the package, then publishes that exact tarball once a maintainer approves the `npm-release` environment.

Upgrading any `@ui-sdk/*` package is a separate PR with its own changeset and a full `npm run check`.
