import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { identityPlugin } from "../identity.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Render layers import core through the public specifier; serve it from source so fixtures need no build.
export default defineConfig({
  root: here("."),
  cacheDir: here("../../../../../node_modules/.vite/fixture-web"),
  plugins: [tailwindcss(), identityPlugin("web")],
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
      "@kind-ui/agent-ui/experimental/genui/kind": here("../../../src/core/genui/kind.ts"),
      "@kind-ui/agent-ui/experimental/genui/surface": here("../../../src/core/genui/surface.ts"),
      "@kind-ui/agent-ui/experimental/genui": here("../../../src/core/genui/index.ts"),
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
      "ai",
      "ai/test",
      "@ai-sdk/workflow/client",
      "@ui-sdk/core",
      "@ui-sdk/web",
      "@ui-sdk/web/agent",
      "@a2ui/web_core/expressions",
      "@a2ui/agent",
      "@a2ui/web_core/state",
      "@ui-sdk/web/slider",
      "@ui-sdk/web/password-input",
      "@ui-sdk/web/input",
      "@ui-sdk/web/date-input",
      "@ui-sdk/web/time-input",
      "@ui-sdk/web/dialog",
      "@ui-sdk/web/select",
      "@ui-sdk/web/tabs",
      "@ui-sdk/web/alert-dialog",
      "@ui-sdk/web/avatar",
      "@ui-sdk/web/button",
      "@ui-sdk/web/checkbox",
      "@ui-sdk/web/collapsible",
      "@ui-sdk/web/file-input",
      "@ui-sdk/web/menu",
      "@ui-sdk/web/progress",
      "@ui-sdk/web/radio",
      "@ui-sdk/web/scroll-area",
      "@ui-sdk/web/textarea",
      "@ui-sdk/web/toggle",
      "@ui-sdk/web/token-input",
      "@ui-sdk/web/toolbar",
      "@ui-sdk/web/tooltip",
      "@ui-sdk/web/tree",
      "@ui-sdk/web/trigger-menu",
    ],
  },
});
