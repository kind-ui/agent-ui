import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { identityPlugin } from "../identity.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Render layers import core through the public specifier; serve it from source so fixtures need no build.
export default defineConfig(({ mode }) => ({
  root: here("."),
  cacheDir: here(`../../../../../node_modules/.vite/fixture-react-${mode}`),
  plugins: [tailwindcss(), identityPlugin("react")],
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
      "@ai-sdk/react",
      "react",
      "react/jsx-dev-runtime",
      "react-dom/client",
      "@ui-sdk/core",
      "@ui-sdk/react/agent",
      "@a2ui/web_core/expressions",
      "@a2ui/agent",
      "@a2ui/web_core/state",
      "@ui-sdk/react/primitive",
      "@ui-sdk/react/slider",
      "@ui-sdk/react/password-input",
      "@ui-sdk/react/input",
      "@ui-sdk/react/date-input",
      "@ui-sdk/react/time-input",
      "@ui-sdk/react/dialog",
      "@ui-sdk/react/select",
      "@ui-sdk/react/tabs",
      "@ui-sdk/react/alert-dialog",
      "@ui-sdk/react/avatar",
      "@ui-sdk/react/button",
      "@ui-sdk/react/checkbox",
      "@ui-sdk/react/collapsible",
      "@ui-sdk/react/file-input",
      "@ui-sdk/react/menu",
      "@ui-sdk/react/progress",
      "@ui-sdk/react/radio",
      "@ui-sdk/react/scroll-area",
      "@ui-sdk/react/textarea",
      "@ui-sdk/react/toggle",
      "@ui-sdk/react/token-input",
      "@ui-sdk/react/toolbar",
      "@ui-sdk/react/tooltip",
      "@ui-sdk/react/tree",
      "@ui-sdk/react/trigger-menu",
    ],
  },
  oxc: { jsx: { runtime: "automatic" } },
}));
