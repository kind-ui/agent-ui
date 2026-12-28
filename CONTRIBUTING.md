# Contributing

1. Read [AGENTS.md](AGENTS.md), including "Build on UI SDK", and the spec section for the area you change.
2. Build every component on UI SDK: a `definePrimitive` in `packages/agent-ui/src/core/<component>/`, and `createParts` render files. Read the installed UI SDK docs and the `ui-sdk` skill first.
3. Before pushing, run `npm run check:fast`, `unslop` and `expert-review`. Run targeted browser specs across all five layers where they apply. The full suite runs only in [CI on release PRs or on demand](.github/CI.md#full-browser-suite). See the [verification policy](AGENTS.md#verification-policy).
4. Add a changeset (`npm run changeset`) for user-facing changes.

Hand-written focus, keyboard, scroll, or ARIA code is allowed only for the exceptions in spec §2. A new exception needs a spec change first.

If your change affects bundle size, run `npm run check:size`. Investigate any overage before raising a cap. For intentional growth, edit the affected file under [`scripts/size-budgets/`](scripts/size-budgets), keep the cap within 50 B of the measured size, and write the measurement and reason in that file's `notes`. See [Bundle size budgets](AGENTS.md#bundle-size-budgets) for `./core` aggregate changes.
