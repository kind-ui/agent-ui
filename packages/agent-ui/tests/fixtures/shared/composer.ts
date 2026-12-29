import type {
  AttachmentItem,
  ComposerCommand,
  ComposerDraft,
  ComposerMentionCategory,
  ComposerOptions,
  ComposerTrigger,
  ComposerTriggerItem,
} from "@kind-ui/agent-ui/core";
import { createLocalStorage, type ValueStorage } from "@ui-sdk/core";
import { expose } from "./expose.js";

export const skillTriggers = (params: URLSearchParams): ComposerTrigger[] => [
  {
    char: "$",
    boundary: "word",
    items: [{ value: "format", label: "Format skill" }],
    onPick: ({ value }) => {
      expose({ pickedSkill: value });
      if (params.has("submit-skill")) return "submit";
    },
  },
];

const threads = [
  { value: "thread:launch", label: "Launch checklist" },
  { value: "thread:billing", label: "Billing bug" },
  { value: "thread:onboarding", label: "Onboarding copy" },
];

type Load = { query: string; resolve: () => void; reject: () => void };
// Each search waits until the test settles it through `window.kindMentionLoads`.
const loads: Load[] = [];
expose({ kindMentionLoads: loads });

export const mentions: (ComposerTriggerItem | ComposerMentionCategory)[] = [
  { value: "ada", label: "Ada Lovelace", description: "Research", group: "People" },
  { value: "grace", label: "Grace Hopper", description: "Compilers", group: "People" },
  { value: "alan", label: "Alan Turing", description: "Theory", group: "People" },
  {
    value: "files",
    label: "Files",
    group: "Context",
    items: [
      { value: "files", label: "src/app.ts" },
      { value: "file:README.md", label: "README.md" },
    ],
  },
  {
    value: "changed",
    label: "Files changed",
    group: "Context",
    items: [{ value: "file:CHANGELOG.md", label: "CHANGELOG.md" }],
  },
  {
    value: "threads",
    label: "Threads",
    group: "Context",
    items: (query, { signal }) =>
      new Promise((resolve, reject) => {
        const found = threads.filter((thread) => thread.label.toLowerCase().includes(query.toLowerCase()));
        loads.push({ query, resolve: () => resolve(found), reject: () => reject(new Error("failed")) });
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
  },
];

export const commands: ComposerCommand[] = [
  { value: "summarize", label: "summarize", description: "Summarize the thread", group: "Thread" },
  { value: "explain", label: "explain", description: "Explain the selection", group: "Thread" },
  { value: "status", label: "status", description: "Ask for a status update", group: "Thread", send: true },
  {
    value: "tone",
    label: "tone",
    description: "Set the answer's tone",
    group: "Writing",
    arguments: [{ name: "tone", hint: "<tone>", required: true, items: ["brief", "detailed"] }],
  },
];

export const longCommandDescription =
  "Summarize the current thread and list the next steps without changing the original text. "
    .repeat(4)
    .trim();

export const longCategoryLabel = "Files and folders in the current workspace and every open project";

const longCommands: ComposerCommand[] = Array.from({ length: 60 }, (_, index) => ({
  value: `command-${index + 1}`,
  label: `command-${index + 1}`,
  description: longCommandDescription,
}));

const longMentions = mentions.map((item) =>
  item.value === "files" ? { ...item, label: longCategoryLabel } : item,
);

export const fixtureCommands = (params: URLSearchParams) =>
  params.has("long-commands") ? longCommands : commands;

export const fixtureMentions = (params: URLSearchParams) =>
  params.has("long-commands") ? longMentions : mentions;

export const history = ["What changed in the last release?", "Summarize the open issues"];

type Submission = { draft: ComposerDraft; resolve: () => void; reject: () => void };

/** Each submit waits until the test settles it through `window.kindComposer`. */
export function recorder() {
  const submissions: Submission[] = [];
  const stops: number[] = [];
  const onSubmit = (draft: ComposerDraft) =>
    new Promise<void>((resolve, reject) =>
      submissions.push({ draft, resolve, reject: () => reject(new Error("failed")) }),
    );
  const onStop = () => void stops.push(submissions.length);
  expose({ kindComposer: { submissions, stops } });
  return { onSubmit, onStop };
}

export const imageFile = () =>
  new File(
    [
      Uint8Array.from(
        atob(
          "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAI0lEQVR4nGP8z4AdMOERHyYSLAwM/zHEGBkYGBiQJBhxGAgAPP0FAkvB8m0AAAAASUVORK5CYII=",
        ),
        (char) => char.charCodeAt(0),
      ),
    ],
    "diagram.png",
    { type: "image/png" },
  );

export const attachmentItems = (): AttachmentItem[] => [
  { id: "a", name: "diagram.png", size: 2048, mediaType: "image/png", file: imageFile() },
  { id: "b", name: "notes.md", size: 812, mediaType: "text/markdown" },
  { id: "c", name: "archive.zip", size: 9_000_000, mediaType: "application/zip", error: "type" },
];

export function attachmentsHost(update: (change: (items: AttachmentItem[]) => AttachmentItem[]) => void) {
  const all = attachmentItems();
  expose({
    kindAttachments: {
      remove: (id: string) => update((items) => items.filter((item) => item.id !== id)),
      add: (id: string) =>
        update((items) => [...items, all.find((item) => item.id === id) as AttachmentItem]),
    },
  });
}

type Upload = {
  name: string;
  progress(value: number): void;
  resolve(): void;
  reject(): void;
  aborted: boolean;
};

/** With `?upload`, each attached file uploads until the test settles it through `window.kindUploads`. */
// One list per page: React's StrictMode makes a case's options twice, and the test reads whichever list is exposed.
const uploads: Upload[] = [];

export function uploadOptions(params: URLSearchParams): Pick<ComposerOptions, "upload"> {
  if (!params.has("upload")) return {};
  expose({ kindUploads: uploads });
  return {
    upload: (file, { signal, onProgress }) =>
      new Promise((resolve, reject) => {
        const upload: Upload = {
          name: file.name,
          progress: onProgress,
          resolve: () => resolve({ url: `https://files.example/${file.name}` }),
          reject: () => reject(new Error("failed")),
          aborted: false,
        };
        signal.addEventListener("abort", () => {
          upload.aborted = true;
          reject(signal.reason);
        });
        uploads.push(upload);
      }),
  };
}

export function draftOptions(params: URLSearchParams): Pick<ComposerOptions, "draftKey" | "draftStorage"> {
  if (!params.has("draft")) return {};
  const local = createLocalStorage("kind-drafts");
  const calls: string[] = [];
  const fail = params.get("draft") === "throws";
  const draftStorage: ValueStorage = {
    ...local,
    get: () => (calls.push("get"), local.get()),
    set: (value) => {
      calls.push("set");
      if (fail) throw new DOMException("Full", "QuotaExceededError");
      return local.set(value);
    },
    remove: () => (calls.push("remove"), local.remove()),
  };
  expose({ kindDrafts: { calls } });
  return { draftKey: params.get("draftKey") ?? "chat-1", draftStorage };
}
