import type { PrimitiveContext, SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import type { StepApi } from "./base.js";
import { type LazyStepOptions, type LazyStepState, lazyStepBase } from "./lazy.js";

export type StepOptions = LazyStepOptions & {
  /**
   * A settled row that never opens, like a status line, a divider or "Context compacted": render `StepRow` in place
   * of `StepTrigger`, with no content. The step keeps its status, title, meta and announcements. Read at mount.
   */
  static?: boolean;
};

export type StepState = LazyStepState & {
  /** The `static` option. */
  static: boolean;
};

type StepSlot = SlotDefinition<StepState, StepApi, BaseSlotProps, Record<never, never>>;
type StepSlots = Record<
  "root" | "trigger" | "row" | "icon" | "title" | "meta" | "content" | "children",
  StepSlot
>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type StepPrimitive = ReturnType<typeof definePrimitive<StepOptions, StepState, StepApi, StepSlots>>;

const base = lazyStepBase<StepState, StepApi, StepOptions>();

// A static step never opens: no default, automatic or controlled open reaches it.
const settled = (options: StepOptions): StepOptions =>
  options.static ? { ...options, open: false, defaultOpen: false, autoOpen: "never" } : options;

const refused = () => false;

export const stepPrimitive: StepPrimitive = definePrimitive<StepOptions, StepState, StepApi, StepSlots>({
  name: "kind-step",
  ...base,
  options: { ...base.options, static: "boolean" },
  state: (options) => ({ ...base.state(settled(options)), static: !!options.static }),
  sync: (options) => base.sync(settled(options)),
  api: (context) => {
    const { options, onOptions } = context;
    const view = Object.create(context, {
      options: { value: () => settled(options()) },
      onOptions: {
        value: (listener: Parameters<typeof onOptions>[0]) =>
          onOptions((next, synced) => listener(settled(next), synced)),
      },
    }) as PrimitiveContext<StepOptions, LazyStepState, string>;
    const api = base.api(view);
    if (!context.store.get().static) return api;
    // `expand` and `collapse` read `undefined`, so agents aren't offered them (UI SDK lists only functions).
    return Object.defineProperties(
      { ...api, setOpen: refused, toggle: refused },
      { expand: { get: () => undefined }, collapse: { get: () => undefined } },
    ) as StepApi;
  },
  slots: (slot) => {
    const slots = base.slots(slot);
    return {
      ...slots,
      trigger: slot({ ...slots.trigger, present: (state) => !state.static }),
      // Looks like a trigger through `data-kind-step-row`, which `step.css` gives a host's own rows.
      row: slot({
        present: (state) => state.static,
        attrs: (state) => ({
          "data-kind-step-row": "",
          "data-step-part": "row",
          "data-status": state.status,
          "data-motion": state.motion,
        }),
      }),
      content: slot({
        ...slots.content,
        present: (state, part) => !state.static && (slots.content.present?.(state, part) ?? true),
      }),
    };
  },
});
