import { type ChangeDetails, createChange, hiddenAttrs, openAttrs, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import { bindStepPanel, holdTransitions } from "../step/base.js";

export type MarkdownDetailsOpenChangeReason = "trigger-press" | "find-in-page" | "imperative";

export type MarkdownDetailsOptions = {
  /**
   * Whether the content shows at first, as `<details open>` asks.
   * @default false
   */
  defaultOpen?: boolean;
  /** Called when the content opens or closes, with what caused it. */
  onOpenChange?: (open: boolean, details: ChangeDetails<MarkdownDetailsOpenChangeReason>) => void;
};

export type MarkdownDetailsState = {
  open: boolean;
  /** Whether the content is closing and still shown while its exit plays. */
  exiting: boolean;
};

export type MarkdownDetailsApi = {
  isOpen: () => boolean;
  /** Shows or hides the content. Returns whether the change was accepted. */
  setOpen: (open: boolean) => boolean;
  /** Shows the content. Offered while it's hidden. Returns whether the change was accepted. */
  readonly expand: (() => boolean) | undefined;
  /** Hides the content. Offered while it shows. Returns whether the change was accepted. */
  readonly collapse: (() => boolean) | undefined;
  /** Shows hidden content and hides shown content, as the trigger does. */
  toggle: (event?: Event) => boolean;
  /** Opens the content for find in page. Called by the content slot. */
  reveal: (event: Event) => void;
};

type Slot = SlotDefinition<MarkdownDetailsState, MarkdownDetailsApi, BaseSlotProps, Record<never, never>>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type MarkdownDetailsPrimitive = ReturnType<
  typeof definePrimitive<
    MarkdownDetailsOptions,
    MarkdownDetailsState,
    MarkdownDetailsApi,
    Record<"root" | "trigger" | "summary" | "content", Slot>
  >
>;

/** A `<details>` in Markdown: its summary as a button, over the blocks it shows and hides. */
export const markdownDetailsPrimitive: MarkdownDetailsPrimitive = definePrimitive({
  name: "kind-markdown-details",
  options: { defaultOpen: "boolean", onOpenChange: "callback" },
  state: (options: MarkdownDetailsOptions): MarkdownDetailsState => ({
    open: options.defaultOpen ?? false,
    exiting: false,
  }),
  controlled: ["open"],
  api: (context): MarkdownDetailsApi => {
    const { store } = context;
    const change = createChange(context);
    let wasOpen = store.get().open;
    store.subscribe(() => {
      const { open } = store.get();
      if (open === wasOpen) return;
      wasOpen = open;
      if (!open) store.set({ exiting: true });
    });
    const setOpen = (open: boolean, reason: MarkdownDetailsOpenChangeReason = "imperative", event?: Event) =>
      change("open", open, event ? { reason, event } : { reason });
    return {
      isOpen: () => store.get().open,
      setOpen: (open) => setOpen(open),
      get expand() {
        return store.get().open ? undefined : () => setOpen(true);
      },
      get collapse() {
        return store.get().open ? () => setOpen(false) : undefined;
      },
      toggle: (event) => setOpen(!store.get().open, "trigger-press", event),
      reveal: (event) => void setOpen(true, "find-in-page", event),
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state, part) => ({
        "aria-labelledby": `${part.id}-trigger`,
        "data-motion": "auto",
        ...openAttrs(state.open),
      }),
      bind: (el) => holdTransitions(el),
    }),
    // Step's trigger and content styles and motion, through `data-step-part`.
    trigger: slot({
      role: "button",
      focus: "native",
      press: ({ api }, event) => void api.toggle(event),
      attrs: (state, part) => ({
        id: `${part.id}-trigger`,
        type: "button",
        "aria-expanded": String(state.open),
        "aria-controls": `${part.id}-content`,
        "data-step-part": "trigger",
        ...openAttrs(state.open),
      }),
    }),
    summary: slot({}),
    content: slot({
      attrs: (state, part) => ({
        id: `${part.id}-content`,
        "data-step-part": "content",
        "data-motion": "auto",
        ...openAttrs(state.open),
        ...hiddenAttrs(state.open || state.exiting, true),
      }),
      bind: (el, { api, id, store }) =>
        bindStepPanel(el, {
          isOpen: () => store.get().open,
          isExiting: () => store.get().exiting,
          motion: () => "auto",
          reveal: api.reveal,
          trigger: () =>
            (el.getRootNode() as Document | ShadowRoot).getElementById(`${id}-trigger`) ?? undefined,
          subscribe: store.subscribe,
          exited: () => store.set({ exiting: false }),
        }),
    }),
  }),
  agent: { actions: ["expand", "collapse"] },
});
