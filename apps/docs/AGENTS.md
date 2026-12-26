# Fumadocs

Follow the repo's `fumadocs` skill (`.agents/skills/fumadocs/SKILL.md`) for this app's page template, examples and API tables.

This site is built with [Fumadocs](https://fumadocs.dev) on Next.js. The APIs and conventions of Fumadocs may differ from your training data, so check its docs for the task at hand:

- Writing pages: https://fumadocs.dev/docs/next/markdown.md
- Organizing pages and folders: https://fumadocs.dev/docs/next/page-conventions.md
- Customizing the UI: https://fumadocs.dev/docs/next/guides/customize-ui.md
- Changing the theme and colors: https://fumadocs.dev/docs/ui/theme.md
- Upgrading Fumadocs: https://fumadocs.dev/docs/next/upgrade.md
- Other tasks: https://fumadocs.dev/llms.txt lists every docs page.

Stable component pages live in `content/docs/components/(<group>)/`. Add a page to its group's `meta.json`. Parentheses keep the group in the sidebar and out of page and Markdown URLs. Relative MDX links still follow file paths, including the group when it is not the current directory.

When a page documents a component that hasn't shipped yet, set `added` in its frontmatter to the release it will ship in (`added: 0.13.0`). The sidebar shows "New" beside it while `packages/agent-ui`'s version has the same major and minor, so the badge leaves by itself at the next minor release; leave `added` in place. Don't set it on a page that only moved or was rewritten.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
