import { chromium } from "@playwright/test";
import { parityPages } from "../../packages/agent-ui/tests/fixtures/shared/parity.js";
import { manifests } from "../../registry/layers/index.mjs";

type Server = { layer: string; url: string; ssr: "all" | "wave" };

// Vite transforms a fixture's modules on first request, so a cold server takes seconds per page under load: the
// agent pages fetch over 400 modules, and Solid's first server render takes about 6 s. The first test in every
// worker paid that inside its 30 s timeout. Each server loads the pages that reach its module graph once, before
// any test starts: React's and Web's agent page imports nearly every render file, and a manifest layer loads one
// parity page per case module. Only root projects need every server-rendered page.
const pagesOf = (layer: string, ssr: Server["ssr"]): string[] => {
  const manifest = manifests[layer as keyof typeof manifests];
  if (!manifest) return ["/?c=agent&case=all"];
  const names = [...manifest.components, ...manifest.internals.map((name) => `internal-${name}`)];
  const byCase = new Map(
    names.flatMap((name) => (parityPages[name] ?? []).map((page) => [page.c, page.case])),
  );
  const pages = [...byCase].map(([c, variant]) => `/?c=${c}&case=${variant}`);
  if (ssr === "all") return pages.flatMap((path) => [path, `${path}&ssr`]);
  if (manifest.specs.includes("wave-6/thread-list-shell.spec.ts")) {
    pages.push("/?c=thread-list&case=pinned&ssr");
  }
  return pages;
};

export default async function warmUp() {
  const servers: Server[] = JSON.parse(process.env.KIND_FIXTURE_SERVERS ?? "[]");
  const browser = await chromium.launch();
  try {
    await Promise.all(
      servers.flatMap(({ layer, url, ssr }) => {
        const queue = pagesOf(layer, ssr);
        return Array.from({ length: Math.min(4, queue.length) }, async () => {
          const page = await browser.newPage({ baseURL: url });
          for (let path = queue.shift(); path; path = queue.shift())
            await page.goto(path, { timeout: 120_000 });
          await page.close();
        });
      }),
    );
  } finally {
    await browser.close();
  }
}
