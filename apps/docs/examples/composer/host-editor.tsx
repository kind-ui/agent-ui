"use client";

import type { ComposerEditor } from "@kind-ui/agent-ui/core";
import { textFieldAdapter } from "@ui-sdk/core/trigger-menu";
import { useCallback, useRef, useState } from "react";
import { Composer, ComposerStop, ComposerSubmit, ComposerTriggerMenu } from "@/components/ui/composer";

const mentions = [
  { value: "src/retry.ts", label: "retry.ts", description: "Request retry policy" },
  { value: "src/client.ts", label: "client.ts", description: "API client" },
];

export default function HostEditorExample() {
  const [editor, setEditor] = useState<ComposerEditor>();
  const [status, setStatus] = useState("");
  const finish = useRef<() => void>(undefined);
  const connect = useCallback((field: HTMLTextAreaElement | null) => {
    setEditor(
      field
        ? {
            ...textFieldAdapter(field),
            getValue: () => [field.value],
            setValue: (value) => {
              field.value = value.map((part) => (typeof part === "string" ? part : part.label)).join("");
            },
            focus: (at) => {
              field.focus();
              const offset = at === "start" ? 0 : at === "end" ? field.value.length : at;
              field.setSelectionRange(offset, offset);
            },
          }
        : undefined,
    );
  }, []);

  return (
    <div className="grid gap-2">
      <Composer
        aria-label="Review request"
        editor={editor}
        mentions={mentions}
        onSubmit={({ text }) =>
          new Promise<void>((resolve) => {
            setStatus(`Reviewing: ${text}`);
            finish.current = () => {
              setStatus("Review stopped.");
              resolve();
            };
          })
        }
        onStop={() => finish.current?.()}
      >
        <div style={{ gridArea: "input" }} className="grid gap-1">
          <textarea
            ref={connect}
            aria-label="Review instructions"
            placeholder="Review @retry for timeout handling"
            rows={2}
            className="w-full rounded-md border border-fd-border bg-transparent p-2"
          />
          <ComposerTriggerMenu />
        </div>
        <div style={{ gridArea: "host" }} className="py-1 text-sm text-fd-muted-foreground">
          Reviewing changes against main
        </div>
        <ComposerSubmit />
        <ComposerStop />
      </Composer>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
