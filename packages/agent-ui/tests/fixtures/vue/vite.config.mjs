import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import { identityPlugin } from "../identity.mjs";
import { ssrPlugin } from "../ssr.mjs";
import { optimizedEntries } from "../ui-sdk-entries.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Render layers import core through the public specifier; serve it from source so fixtures need no build.
export default defineConfig({
  root: here("."),
  cacheDir: here("../../../../../node_modules/.vite/fixture-vue"),
  plugins: [vue(), tailwindcss(), identityPlugin("vue"), ssrPlugin()],
  // A file written during a run would otherwise reload open pages and destroy the context a test evaluates in.
  server: { hmr: false },
  resolve: {
    alias: {
      "@kind-ui/agent-ui/experimental/acp/chat": here("../../../src/core/acp-chat.ts"),
      "@kind-ui/agent-ui/experimental/genui/data-table": here(
        "../../../src/core/genui/blocks/data-table/index.ts",
      ),
      "@kind-ui/agent-ui/experimental/genui/facts": here("../../../src/core/genui/blocks/facts/index.ts"),
      "@kind-ui/agent-ui/core": here("../../../src/core/index.ts"),
      "@kind-ui/agent-ui/adapters/ai-sdk/harness": here("../../../src/adapters/ai-sdk/harness.ts"),
      "@kind-ui/agent-ui/adapters/ai-sdk/branches": here("../../../src/adapters/ai-sdk/branches.ts"),
      "@kind-ui/agent-ui/adapters/ai-sdk/connection": here("../../../src/adapters/ai-sdk/connection.ts"),
      "@kind-ui/agent-ui/adapters/ai-sdk/threads": here("../../../src/adapters/ai-sdk/threads.ts"),
      "@kind-ui/agent-ui/adapters/ai-sdk/internal": here("../../../src/adapters/ai-sdk/internal.ts"),
      "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server": here(
        "../../../src/adapters/ai-sdk/genui/server.ts",
      ),
      "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui": here(
        "../../../src/adapters/ai-sdk/genui/index.ts",
      ),
      "@kind-ui/agent-ui/adapters/ai-sdk": here("../../../src/adapters/ai-sdk/index.ts"),
    },
  },
  optimizeDeps: {
    include: [
      "katex",
      "mermaid",
      "shiki/core",
      "shiki/engine/javascript",
      "shiki/langs",
      "vue",
      "ai",
      "ai/test",
      "@ai-sdk/workflow/client",
      "@ai-sdk/vue",
      "@ui-sdk/core",
      ...optimizedEntries("vue"),
    ],
  },
});
