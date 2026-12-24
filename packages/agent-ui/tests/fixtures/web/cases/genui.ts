import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { kindCatalog, kindReaders } from "@kind-ui/agent-ui/experimental/genui/kind";
import type { SurfaceData } from "@kind-ui/agent-ui/experimental/genui/surface";
import type { AgentAction } from "@ui-sdk/web/agent";
import { basicBlocks } from "../../../../src/web/genui/blocks.basic.js";
import { kindBlocks } from "../../../../src/web/genui/blocks.kind.js";
import { defineSurface } from "../../../../src/web/genui/surface.js";
import {
  actionHost,
  booking,
  designs,
  examples,
  messagesRecord,
  mixed,
  rows,
  streamOf,
  updateRow,
} from "../../shared/genui.js";

const host = actionHost();
export const allow = (step: AgentAction) => !step.confirm || host.agent.permit;

const page = () => {
  const el = document.createElement("div");
  el.className = "flex w-full max-w-[40rem] flex-col gap-4 p-6";
  return el;
};

const surface = (id: string, data: SurfaceData) => {
  defineSurface();
  const el = document.createElement("kind-surface");
  el.id = id;
  el.data = data;
  return el;
};

const listen = (el: HTMLElementTagNameMap["kind-surface"]) =>
  el.addEventListener("surfaceaction", (event) =>
    event.detail.waitUntil(host.onAction(event.detail.value, event.detail)),
  );

const example = (root: HTMLElement, params: URLSearchParams) => {
  const el = page();
  el.append(surface("surface", { messages: examples[params.get("name") ?? ""] ?? [] }));
  root.append(el);
};

const stream = (root: HTMLElement, params: URLSearchParams) => {
  const steps = streamOf(examples[params.get("name") ?? ""] ?? []);
  let count = 0;
  const el = page();
  const shown = surface("surface", { messages: [] });
  shown.streaming = true;
  el.append(
    Object.assign(document.createElement("p"), { id: "above", textContent: "Above the surface" }),
    shown,
  );
  root.append(el);
  Object.assign(window, {
    kindGenui: {
      steps: steps.length,
      kinds: steps.map((message) => Object.keys(message as object).find((key) => key !== "version")),
      step: () => {
        count = Math.min(count + 1, steps.length);
        shown.data = { messages: steps.slice(0, count) };
      },
      finish: () => {
        shown.streaming = false;
      },
    },
  });
};

const rowsCase = (root: HTMLElement, params: URLSearchParams) => {
  let data = rows(Number(params.get("n") ?? 10));
  const el = page();
  const shown = surface("surface", data);
  el.append(shown);
  root.append(el);
  Object.assign(window, {
    kindGenui: {
      update: (index: number, name: string) => {
        data = updateRow(data, index, name);
        shown.data = data;
      },
    },
  });
};

const action = (readOnly: boolean) => (root: HTMLElement) => {
  const el = page();
  const shown = surface("surface", booking);
  shown.readOnly = readOnly;
  listen(shown);
  el.append(shown);
  root.append(el);
  Object.assign(window, {
    kindAgent: host.agent,
    kindGenui: {
      ...host.handle,
      reply: () => {
        shown.readOnly = true;
      },
    },
  });
};

const turns = (root: HTMLElement) => {
  const el = page();
  const surfaces = [0, 1].map((index) => {
    const shown = surface(`surface-${index}`, booking);
    shown.label = `Answer ${index + 1}`;
    shown.readOnly = index !== 1;
    listen(shown);
    return shown;
  });
  el.append(...surfaces);
  root.append(el);
  const live = (index: number) =>
    surfaces.forEach((shown, each) => {
      shown.readOnly = each !== index;
    });
  Object.assign(window, {
    kindGenui: { ...host.handle, reply: () => live(-1), branch: live },
  });
};

const messages = (root: HTMLElement) => {
  const record = messagesRecord();
  Object.assign(window, { kindRecord: record });
  const el = page();
  const shown = surface("surface", { messages: (window as { kindMessages?: unknown[] }).kindMessages ?? [] });
  shown.openUrl = (url) => record.opened.push(url);
  shown.addEventListener("surfaceaction", (event) => {
    record.actions.push(event.detail.value);
  });
  shown.addEventListener("surfaceerror", (event) => {
    record.errors.push(event.detail.value);
  });
  el.append(shown);
  root.append(el);
};

const withKind = (root: HTMLElement, data: SurfaceData) => {
  const el = page();
  const shown = surface("surface", data);
  shown.catalogs = [basicCatalog, kindCatalog];
  shown.readers = kindReaders;
  shown.blocks = { ...basicBlocks, ...kindBlocks };
  el.append(shown);
  root.append(el);
};

export const cases = {
  mixed: (root: HTMLElement) => withKind(root, mixed),
  design: (root: HTMLElement, params: URLSearchParams) =>
    withKind(root, designs[params.get("name") ?? ""] ?? mixed),
  example,
  stream,
  rows: rowsCase,
  action: action(false),
  "read-only": action(true),
  turns,
  messages,
};
