import type { ToolCall } from "@kind-ui/agent-ui";
import { defineTool, registerToolResult } from "../../../../src/web/tool.js";
import { confirmationHost } from "../../shared/confirmation.js";

const { host, approve, deny } = confirmationHost();

type Row = Partial<
  Pick<HTMLElementTagNameMap["kind-tool"], "status" | "error" | "motion" | "label" | "canRetry">
> & {
  call: ToolCall;
};

const call = (name: string, fields: Partial<ToolCall> = {}): ToolCall => ({
  toolCallId: name,
  name,
  dynamic: false,
  input: { state: "ready", value: { query: "steps" } },
  ...fields,
});

// Each retry waits for the test to resolve it.
const retries: { reason: string; source: string; resolve(): void }[] = [];

const initial: Record<string, Row> = {
  search: { call: call("search_docs", { input: { state: "streaming", value: { query: "ste" } } }) },
  read: { call: call("read_file", { input: { state: "ready", value: { path: "README.md" } } }) },
  run: { call: call("run_tests") },
  approve: {
    call: call("delete_file", { approval: { approvalId: "a1", generation: 1, state: "requested" } }),
  },
  done: { call: call("summarize", { output: { state: "available", value: "Found **3** results." } }) },
  failed: {
    call: call("fetch_url", { outcome: "error" }),
    error: { message: "Request timed out after 30 s." },
  },
  retry: {
    call: call("fetch_page", { outcome: "error" }),
    error: { message: "Rate limited." },
    canRetry: true,
  },
};

const many = (size: number) =>
  Object.fromEntries(Array.from({ length: size }, (_, i) => [`tool-${i}`, { call: call(`tool_${i}`) }]));

const tools = (rows: Record<string, Row>) => (root: HTMLElement) => {
  defineTool();
  const list = document.createElement("div");
  list.className = "flex w-[28rem] flex-col gap-2 p-6";
  for (const [id, row] of Object.entries(rows)) {
    const tool = document.createElement("kind-tool");
    tool.id = id;
    Object.assign(tool, row);
    list.append(tool);
  }
  const approval = list.querySelector("#approve") as HTMLElementTagNameMap["kind-tool"] | null;
  if (approval) {
    approval.canApprove = true;
    approval.canDeny = true;
    approval.addEventListener("approve", (event) =>
      event.detail.waitUntil(Promise.resolve(approve(event.detail.value, event.detail))),
    );
    approval.addEventListener("deny", (event) =>
      event.detail.waitUntil(Promise.resolve(deny(event.detail.value, event.detail))),
    );
  }
  (list.querySelector("#retry") as HTMLElementTagNameMap["kind-tool"] | null)?.addEventListener(
    "retry",
    ({ detail }) =>
      detail.waitUntil(
        new Promise<void>(
          (resolve) => void retries.push({ reason: detail.reason, source: detail.source, resolve }),
        ),
      ),
  );
  root.append(list);
  const element = (id: string) => root.querySelector(`#${id}`) as HTMLElementTagNameMap["kind-tool"];
  Object.assign(window, {
    kindHost: host,
    kindTool: {
      retries,
      set: (id: string, next: Partial<Row>) => Object.assign(element(id), next),
      setCall: (id: string, next: Partial<ToolCall>) => {
        element(id).call = { ...(element(id).call as ToolCall), ...next };
      },
    },
  });
};

export const cases = {
  all: tools(initial),
  "owned-output": (root: HTMLElement) => {
    defineTool();
    const unregister = registerToolResult("custom", {
      chrome: false,
      render: ({ value }, current) => {
        const result = current ?? document.createElement("p");
        result.textContent = `Rendered: ${String(value)}`;
        return result;
      },
    });
    const tool = document.createElement("kind-tool");
    tool.id = "owned";
    tool.call = call("custom", { output: { state: "preliminary", value: "changes" } });
    tool.detail = "+4 −1";
    tool.titleHref = "#file";
    const authored = document.createElement("kind-tool");
    authored.id = "authored";
    authored.call = tool.call;
    authored.defaultOpen = true;
    const content = document.createElement("kind-tool-content");
    const output = document.createElement("kind-tool-output");
    output.innerHTML = "<p>Host output</p>";
    content.append(output);
    authored.append(content);
    root.append(tool, authored);
    Object.assign(window, { kindUnregisterToolResult: unregister });
  },
  "many-10": tools(many(10)),
  "many-500": tools(many(500)),
};
