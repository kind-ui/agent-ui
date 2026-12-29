<!--
  A calm callout: its mark, its `label` as the title, the reset line with `resetsAt`, `children` as its text, then
  `actions` and Dismiss while `onDismiss` is set and it's `dismissible`. To arrange the parts yourself, use
  `NoticeRoot`.
-->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { NoticeActions, NoticeDescription, NoticeDismiss, NoticeIcon, NoticeReset, NoticeTitle, parts } from "./index.js";

  // `Omit` would drop the options: part props carry an index signature for attributes.
  type RootProps = ComponentProps<typeof parts.Root>;

  let {
    children,
    actions,
    heading,
    icon,
    ...props
  }: {
    [Key in keyof RootProps as Key extends "children" | "heading" | "icon" ? never : Key]: RootProps[Key];
  } & {
    /** A title of your own, like translated markup or a link, in place of `label`. Announcements read only `label`. */
    heading?: string | Snippet;
    /** A mark of your own in place of the variant's status mark. The variant still names it. */
    icon?: Snippet;
    /** The notice's text. */
    children?: Snippet;
    /** Buttons that act on the notice, like "Retry". */
    actions?: Snippet;
  } = $props();
</script>

<parts.Root {...props} {heading} {icon}>
  <NoticeIcon
  /><NoticeTitle
  /><NoticeReset
  /><NoticeDescription>{@render children?.()}</NoticeDescription
  ><NoticeActions>{@render actions?.()}</NoticeActions
  ><parts.Copy>{#snippet children({ label }: { label: string })}{label}{/snippet}</parts.Copy><NoticeDismiss />
</parts.Root>
