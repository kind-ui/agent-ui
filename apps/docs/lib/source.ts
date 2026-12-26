import { llms, loader } from "fumadocs-core/source";
import { statusBadgesPlugin } from "fumadocs-core/source/plugins/status-badges";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";
import { defineDocs } from "fumadocs-mdx/macro";
import { createElement } from "react";
import { z } from "zod";
import { NewBadge } from "@/components/new-badge";
import agentUi from "../../../packages/agent-ui/package.json";
import { basePath, docsRoute, origin } from "./shared";

const minor = (version: string) => version.split(".").slice(0, 2).join(".");

const docs = defineDocs({
  dir: "content/docs",
  docs: {
    schema: pageSchema
      .extend({
        /** The release a page's component first shipped in, like `0.12.0`. */
        added: z
          .string()
          .regex(/^\d+\.\d+\.\d+$/)
          .optional(),
      })
      // A page added in this minor release shows "New" in the sidebar until the next one.
      .transform((page) => ({
        ...page,
        status: page.added && minor(page.added) === minor(agentUi.version) ? "new" : undefined,
      })),
    postprocess: {
      // Plain Markdown, so `<ExampleCode>` and `<Install>` show the code `source.config.ts` puts in their place.
      includeProcessedMarkdown: { output: "string" },
    },
  },
  meta: {
    schema: metaSchema,
  },
});

export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
  plugins: [statusBadgesPlugin({ renderBadge: () => createElement(NewBadge) })],
});

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText("processed")}`,
  // A static build has no `Accept` negotiation, so Markdown lives under `/llms.mdx`.
  renderUrl: (item) =>
    `${origin}${basePath}${/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url}`,
});
