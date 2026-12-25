<script lang="ts">
  import { Markdown } from "@/components/ui/svelte/markdown/index.js";
  import FileCode from "./FileCode.svelte";
  import FileLink from "./FileLink.svelte";

  const source = "The redirect loses its query in [auth.ts, line 42](src/auth.ts:42), called from `src/session.ts`.";
</script>

<Markdown {source} components={{ link: FileLink, inlineCode: FileCode }} />
