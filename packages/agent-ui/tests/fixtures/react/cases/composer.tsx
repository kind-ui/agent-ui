import {
  type AttachmentItem,
  type ComposerDraft,
  type ComposerEditor,
  createComposerController,
  type MotionMode,
} from "@kind-ui/agent-ui/core";
import { textFieldAdapter } from "@ui-sdk/core/trigger-menu";
import { useCallback, useEffect, useState } from "react";
import { Attachments } from "../../../../src/react/attachments.js";
import {
  Composer,
  ComposerAttach,
  ComposerAttachments,
  ComposerControls,
  ComposerInput,
  ComposerRestored,
  ComposerRestoreStash,
  ComposerSendMenu,
  ComposerStash,
  ComposerSteer,
  ComposerStop,
  ComposerSubmit,
  ComposerTriggerMenu,
} from "../../../../src/react/composer.js";
import { Queue } from "../../../../src/react/queue.js";
import {
  attachmentItems,
  attachmentsHost,
  draftOptions,
  fixtureCommands,
  fixtureMentions,
  history,
  recorder,
  skillTriggers,
  uploadOptions,
} from "../../shared/composer.js";

const unsettled = new Promise<void>(() => {});
type FullProps = {
  params: URLSearchParams;
  submitOn?: "enter" | "mod-enter";
  drafts: ReturnType<typeof draftOptions>;
} & ReturnType<typeof recorder>;

function Full({ params, submitOn, drafts, onSubmit, onStop }: FullProps) {
  const [mounted, setMounted] = useState(true);
  const engine = params.has("engine");
  const [running, setRunning] = useState(engine);
  const [draft, setDraft] = useState<ComposerDraft>({ text: "", tokens: [], attachments: [] });
  const [draftKey, setDraftKey] = useState(params.get("draftKey") ?? "chat-1");
  const [uploads] = useState(() => uploadOptions(params));
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [controller] = useState(createComposerController);
  const [hostItems, setHostItems] = useState<AttachmentItem[]>();
  useEffect(() => {
    Object.assign(window, {
      unmountComposer: () => setMounted(false),
      remountComposer: () => setMounted(true),
      setDraftKey,
      composerEditor: controller,
      setHostItems,
    });
  }, [controller]);
  if (!mounted) return null;
  return (
    <div className="mx-auto max-w-xl p-6">
      {params.has("trigger-portal") ? <div data-trigger-portal="" ref={setPortal} /> : null}
      <Composer
        aria-label="Message"
        controller={controller}
        mentions={fixtureMentions(params)}
        commands={fixtureCommands(params)}
        {...(params.has("skill-trigger") && { triggers: skillTriggers(params) })}
        history={history}
        accept="image/*,.txt,.md"
        maxSize={3072}
        submitOn={submitOn ?? "enter"}
        onSubmit={onSubmit}
        {...(engine ? { holdSend: true, draftStash: true, running } : {})}
        {...drafts}
        {...uploads}
        {...(params.has("focus") ? { focusOnPaste: true, focusOnOpen: true } : {})}
        {...(params.has("draft") ? { draftKey } : {})}
        {...(params.has("controlled") ? { value: draft } : {})}
        onValueChange={(value, details) => {
          if ((window as { refuseEdits?: boolean }).refuseEdits) details.cancel();
          else if (params.has("defer-skill") && value.tokens.length)
            Object.assign(window, { acceptSkillDraft: () => setDraft(value) });
          else setDraft(value);
        }}
        {...(params.has("stop") ? { onStop } : {})}
        {...(params.has("motion") ? { motion: params.get("motion") as MotionMode } : {})}
      >
        {engine ? <Queue motion={(params.get("motion") as MotionMode | null) ?? undefined} /> : null}
        <ComposerAttachments
          items={hostItems}
          onRemove={(id) => setHostItems((items) => items?.filter((item) => item.id !== id))}
          onRetry={(id) =>
            setHostItems((items) =>
              items?.map((item) => (item.id === id ? { id, name: item.name, progress: 0 } : item)),
            )
          }
        />
        <ComposerInput
          aria-label="Prompt"
          placeholder="Ask anything. Type @ to mention, / for commands"
          {...(params.has("submit-skill") && {
            tokenKinds: { mention: { render: ({ label }: { label: string }) => `Skill: ${label}` } },
          })}
          onKeyDownCapture={(event) => {
            if (event.key === "Enter" && (window as { blockEnter?: boolean }).blockEnter)
              event.preventDefault();
          }}
        >
          <ComposerTriggerMenu
            container={portal ?? undefined}
            {...(params.has("skill-trigger") && {
              renderItem: ({ label }: { label: string }) => <strong>{label} (custom row)</strong>,
            })}
          />
        </ComposerInput>
        <ComposerAttach />
        <ComposerRestored />
        <ComposerSubmit>{params.has("custom") ? "Send prompt" : undefined}</ComposerSubmit>
        <ComposerStop>{params.has("custom") ? "Stop reply" : undefined}</ComposerStop>
        {params.has("custom") ? <span data-unplaced>Unplaced control</span> : null}
        {engine ? (
          <>
            <div style={{ gridArea: "restored" }}>
              <ComposerStash>Stash draft</ComposerStash>
              <ComposerRestoreStash>Restore stashed draft</ComposerRestoreStash>
            </div>
            <ComposerSendMenu>
              <ComposerSteer />
            </ComposerSendMenu>
          </>
        ) : null}
      </Composer>
      {engine ? (
        <button type="button" onClick={() => setRunning(false)}>
          Finish turn
        </button>
      ) : null}
      {params.has("focus") ? <input aria-label="Elsewhere" /> : null}
    </div>
  );
}

function AttachmentsCase({ params }: { params: URLSearchParams }) {
  const [items, setItems] = useState(attachmentItems);
  useEffect(() => attachmentsHost(setItems), []);
  return (
    <div className="p-6">
      <Attachments
        aria-label="Files"
        items={items}
        onRemove={(id) => setItems((current) => current.filter((item) => item.id !== id))}
        {...(params.has("motion") ? { motion: params.get("motion") as MotionMode } : {})}
      />
    </div>
  );
}

export const cases = {
  "host-editor": () => <HostEditorCase {...recorder()} />,
  safeguards: () => (
    <div className="mx-auto max-w-xl p-6">
      <Composer
        maxLength={100}
        suggestion="Explain the changes in this branch"
        redactSecrets
        onSubmit={() => {}}
      >
        <Queue
          items={[
            { id: "review", title: "Review the updated tests", status: "pending" },
            { id: "summary", title: "Summarize the changes", status: "pending" },
          ]}
          onEdit={() => {}}
        />
        <ComposerInput aria-label="Prompt" placeholder="Ask a question" />
        <ComposerSubmit />
      </Composer>
    </div>
  ),
  shell: () => (
    <Composer
      aria-label="Message"
      className="border-[rgb(1,2,3)] data-[pending]:opacity-50"
      onSubmit={() => unsettled}
    >
      <ComposerInput aria-label="Prompt" />
      <ComposerSubmit>Send</ComposerSubmit>
    </Composer>
  ),
  full: (params: URLSearchParams) => <Full params={params} drafts={draftOptions(params)} {...recorder()} />,
  "mod-enter": (params: URLSearchParams) => (
    <Full params={params} submitOn="mod-enter" drafts={draftOptions(params)} {...recorder()} />
  ),
  attachments: (params: URLSearchParams) => <AttachmentsCase params={params} />,
};

function HostEditorCase({ onSubmit, onStop }: ReturnType<typeof recorder>) {
  const [editor, setEditor] = useState<ComposerEditor>();
  const connect = useCallback((field: HTMLTextAreaElement | null) => {
    setEditor(
      field
        ? {
            ...textFieldAdapter(field),
            getValue: () => [field.value],
            setValue: (value) => {
              field.value = value.join("");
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
    <div style={{ width: "260px" }}>
      <Composer
        aria-label="Message"
        editor={editor}
        mentions={[{ value: "retry", label: "retry.ts" }]}
        commands={[{ value: "status", label: "status", send: true }]}
        triggers={[
          {
            char: "$",
            boundary: "word",
            items: [{ value: "format", label: "format" }],
            onPick: () => "submit",
          },
        ]}
        onSubmit={onSubmit}
        onStop={onStop}
      >
        <div style={{ gridArea: "input" }}>
          <textarea aria-label="Prompt" ref={connect} />
          <ComposerTriggerMenu />
        </div>
        <p style={{ gridArea: "host" }} data-host-row="">
          Reviewing main
        </p>
        <ComposerControls className="[&>[data-composer-control]]:contents">
          <button style={{ width: "75px", flexShrink: 0 }} type="button">
            Scope
          </button>
          <span style={{ display: "contents" }}>
            <button style={{ width: "220px", flexShrink: 0 }} type="button">
              Prompt settings
            </button>
          </span>
        </ComposerControls>
        <ComposerSubmit />
        <ComposerStop />
      </Composer>
    </div>
  );
}
