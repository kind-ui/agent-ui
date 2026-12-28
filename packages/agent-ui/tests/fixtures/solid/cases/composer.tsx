import {
  type AttachmentItem,
  type ComposerDraft,
  createComposerController,
  type MotionMode,
} from "@kind-ui/agent-ui/core";
import { createSignal, flush, onSettled, Show } from "solid-js";
import { Attachments } from "../../../../src/solid/attachments.js";
import {
  Composer,
  ComposerAttach,
  ComposerAttachments,
  ComposerInput,
  ComposerRestored,
  ComposerRestoreStash,
  ComposerSendMenu,
  ComposerStash,
  ComposerSteer,
  ComposerStop,
  ComposerSubmit,
  ComposerTriggerMenu,
} from "../../../../src/solid/composer.js";
import { Queue } from "../../../../src/solid/queue.js";
import {
  attachmentItems,
  attachmentsHost,
  draftOptions,
  fixtureCommands,
  fixtureMentions,
  history,
  recorder,
  uploadOptions,
} from "../../shared/composer.js";
import { expose } from "../../shared/expose.js";

const unsettled = new Promise<void>(() => {});
type FullProps = {
  params: URLSearchParams;
  submitOn?: "enter" | "mod-enter";
  drafts: ReturnType<typeof draftOptions>;
} & ReturnType<typeof recorder>;

function Full(props: FullProps) {
  const [mounted, setMounted] = createSignal(true);
  const [running, setRunning] = createSignal(() => props.params.has("engine"));
  const [draft, setDraft] = createSignal<ComposerDraft>({ text: "", tokens: [], attachments: [] });
  const [hostItems, setHostItems] = createSignal<AttachmentItem[]>([]);
  const controller = createComposerController();
  const [draftKey, setDraftKey] = createSignal(() => props.params.get("draftKey") ?? "chat-1");
  const { upload } = uploadOptions(props.params);
  let frame: HTMLDivElement | undefined;
  onSettled(() => {
    expose({
      composerEditor: controller,
      setHostItems: (items: AttachmentItem[]) => {
        setHostItems(items);
        flush();
      },
      unmountComposer: () => {
        setMounted(false);
        flush();
      },
      remountComposer: () => {
        setMounted(true);
        flush();
      },
      setDraftKey: (key: string) => {
        setDraftKey(key);
        flush();
      },
    });
    const blockEnter = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (window as { blockEnter?: boolean }).blockEnter) event.preventDefault();
    };
    frame?.addEventListener("keydown", blockEnter, true);
    return () => frame?.removeEventListener("keydown", blockEnter, true);
  });
  return (
    <div ref={frame} class="mx-auto max-w-xl p-6">
      <Show when={mounted()}>
        <Composer
          aria-label="Message"
          controller={controller}
          mentions={fixtureMentions(props.params)}
          commands={fixtureCommands(props.params)}
          history={history}
          accept="image/*,.txt,.md"
          maxSize={3072}
          submitOn={props.submitOn ?? "enter"}
          onSubmit={props.onSubmit}
          holdSend={props.params.has("engine")}
          draftStash={props.params.has("engine")}
          running={running()}
          draftStorage={props.drafts.draftStorage}
          upload={upload}
          focusOnPaste={props.params.has("focus")}
          focusOnOpen={props.params.has("focus")}
          draftKey={props.params.has("draft") ? draftKey() : props.drafts.draftKey}
          {...(props.params.has("controlled")
            ? {
                get value() {
                  return draft();
                },
              }
            : {})}
          onValueChange={(value, details) => {
            if ((window as { refuseEdits?: boolean }).refuseEdits) details.cancel();
            else setDraft(value);
          }}
          onStop={props.params.has("stop") ? props.onStop : undefined}
          motion={props.params.has("motion") ? (props.params.get("motion") as MotionMode) : undefined}
        >
          <Show when={props.params.has("engine")}>
            <Queue motion={(props.params.get("motion") as MotionMode | null) ?? undefined} />
          </Show>
          <ComposerAttachments
            items={hostItems()}
            onRemove={(id) => setHostItems((items) => items.filter((item) => item.id !== id))}
            onRetry={(id) =>
              setHostItems((items) =>
                items.map((item) => (item.id === id ? { id, name: item.name, progress: 0 } : item)),
              )
            }
          />
          <ComposerInput aria-label="Prompt" placeholder="Ask anything. Type @ to mention, / for commands">
            <ComposerTriggerMenu />
          </ComposerInput>
          <ComposerAttach />
          <ComposerRestored />
          <ComposerSubmit>{props.params.has("custom") ? "Send prompt" : undefined}</ComposerSubmit>
          <ComposerStop>{props.params.has("custom") ? "Stop reply" : undefined}</ComposerStop>
          <Show when={props.params.has("custom")}>
            <span data-unplaced>Unplaced control</span>
          </Show>
          <Show when={props.params.has("engine")}>
            <div style={{ "grid-area": "restored" }}>
              <ComposerStash>Stash draft</ComposerStash>
              <ComposerRestoreStash>Restore stashed draft</ComposerRestoreStash>
            </div>
            <ComposerSendMenu>
              <ComposerSteer />
            </ComposerSendMenu>
          </Show>
        </Composer>
        <Show when={props.params.has("engine")}>
          <button type="button" onClick={() => setRunning(false)}>
            Finish turn
          </button>
        </Show>
        <Show when={props.params.has("focus")}>
          <input aria-label="Elsewhere" />
        </Show>
      </Show>
    </div>
  );
}

function AttachmentsCase(props: { params: URLSearchParams }) {
  const [items, setItems] = createSignal(attachmentItems());
  onSettled(() =>
    attachmentsHost((change) => {
      setItems(change);
      flush();
    }),
  );
  return (
    <div class="p-6">
      <Attachments
        aria-label="Files"
        items={items()}
        onRemove={(id) => setItems((current) => current.filter((item) => item.id !== id))}
        motion={props.params.has("motion") ? (props.params.get("motion") as MotionMode) : undefined}
      />
    </div>
  );
}

export const cases = {
  shell: () => (
    <Composer
      aria-label="Message"
      class="border-[rgb(1,2,3)] data-[pending]:opacity-50"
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
