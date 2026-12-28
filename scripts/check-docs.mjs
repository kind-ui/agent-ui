#!/usr/bin/env node
// Serves the docs' static export as a plain file server would (a folder serves its index.html, no rewrites) and
// opens every page, failing on any page error or console error, such as a hydration mismatch.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const out = join(dirname(fileURLToPath(import.meta.url)), "../apps/docs/out");
// Any free port, so parallel runs don't collide; `KIND_DOCS_PORT` fixes one.
const port = Number(process.env.KIND_DOCS_PORT ?? 0);
let origin = "http://127.0.0.1";
const basePath = process.env.NEXT_PUBLIC_DOCS_BASE_PATH ?? "";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
};

// Every page: the export writes each one as a folder with an index.html.
const pagesIn = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter(
      (file) => file.endsWith("index.html") && !file.startsWith("404") && !file.startsWith("_not-found"),
    )
    .map((file) => `/${dirname(file)}/`.replace("/./", "/"))
    .sort();

function fileFor(url) {
  const { pathname } = new URL(url, origin);
  const path = pathname.startsWith(basePath) ? pathname.slice(basePath.length) : pathname;
  try {
    const file = join(out, decodeURIComponent(path));
    return existsSync(file) && statSync(file).isDirectory() ? join(file, "index.html") : file;
  } catch {
    return undefined;
  }
}

function serve() {
  const server = createServer((request, response) => {
    const file = fileFor(request.url);
    if (!file?.startsWith(out) || !existsSync(file)) {
      response.statusCode = 404;
      return response.end();
    }
    response.setHeader("content-type", types[extname(file)] ?? "text/plain");
    response.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => {
    server.once("error", (error) =>
      reject(error.code === "EADDRINUSE" ? new Error(`port ${port} is in use`) : error),
    );
    server.listen(port, "127.0.0.1", () => {
      origin = `http://127.0.0.1:${server.address().port}`;
      resolve(server);
    });
  });
}

async function check() {
  if (!existsSync(out)) throw new Error("no docs export; run `npm run build:docs` first");
  const pages = pagesIn(out);
  const server = await serve();
  const browser = await chromium.launch();
  // Errors by page, so they print in page order however the loads interleave.
  const errors = pages.map(() => []);
  const open = async (index) => {
    const path = pages[index];
    const found = errors[index];
    // `newPage` makes a fresh context, so pages share no storage.
    const page = await browser.newPage();
    try {
      page.on("pageerror", (error) => found.push(`${path}: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") found.push(`${path}: ${message.text()} ${message.location().url}`);
      });
      const response = await page.goto(origin + basePath + path, { waitUntil: "networkidle" });
      if (!response.ok()) found.push(`${path}: ${response.status()}`);
    } catch (error) {
      found.push(`${path}: ${error.message}`);
    } finally {
      await page.close();
    }
  };
  // Each load mostly waits out `networkidle`'s quiet half second, so a few run at once (`KIND_DOCS_JOBS`).
  let next = 0;
  const worker = async () => {
    while (next < pages.length) await open(next++);
  };
  try {
    await Promise.all(Array.from({ length: Number(process.env.KIND_DOCS_JOBS) || 4 }, worker));
  } finally {
    await browser.close();
    server.close();
  }
  const found = errors.flat();
  if (found.length) throw new Error(found.join("\n  "));
  console.log(`opened ${pages.length} docs pages with no errors`);
}

check().catch((error) => {
  console.error(`check-docs: ${error.message}`);
  process.exit(1);
});
