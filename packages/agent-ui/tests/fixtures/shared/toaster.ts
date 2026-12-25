import { expose } from "./expose.js";

type Queue = (message: string, options?: Record<string, unknown>) => unknown;

/** The toasts each layer's `?c=toaster` page shows, from buttons or on load. */
export function toasterHost(toast: Queue) {
  const calls: string[] = [];
  const show = {
    saved: () => toast("Changes saved", { id: "saved", type: "success", duration: Infinity }),
    archived: () =>
      toast("Chat archived", {
        id: "archived",
        duration: Infinity,
        action: { label: "Undo", onAction: () => void calls.push("undo") },
      }),
    failed: () =>
      toast("Couldn't save", {
        id: "failed",
        type: "error",
        description: "Check your connection, then try again.",
        duration: Infinity,
      }),
    upload: () => toast("Uploading report.pdf", { id: "upload", type: "loading" }),
    link: () =>
      toast("Report ready", {
        id: "link",
        duration: Infinity,
        action: { label: "View", href: "#report" },
      }),
    // Takes the link toast's place with a button whose call never settles.
    retry: () =>
      toast("Report not ready", {
        id: "link",
        duration: Infinity,
        action: {
          label: "Retry",
          onAction: () => {
            calls.push("retry");
            return new Promise(() => {});
          },
        },
      }),
    ask: () =>
      toast("Replace the file?", {
        id: "ask",
        duration: Infinity,
        dismissible: false,
        action: { label: "Replace", onAction: () => void calls.push("replace") },
        cancel: { label: "Keep", onCancel: () => void calls.push("keep") },
      }),
  };
  const stack = () => {
    show.saved();
    show.archived();
    show.failed();
  };
  expose({ kindHost: { calls } });
  return { show, stack };
}

export const TOASTS = [
  ["saved", "Save"],
  ["archived", "Archive"],
  ["failed", "Fail"],
  ["upload", "Upload"],
  ["link", "Publish"],
  ["retry", "Retry later"],
  ["ask", "Replace"],
] as const;
