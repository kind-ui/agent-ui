import type { SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import type { StepApi, StepState } from "../step/base.js";
import { stepGroupDisclosure } from "./disclosure.js";
import type { StepGroupOptions } from "./step-group.js";
import { stepGroupWords } from "./title.js";

export type StepGroupHeaderOptions = Omit<StepGroupOptions, "minItems" | "virtualize" | "onRowsChange"> & {
  /** Total rows in the host's list. Defaults to the number of `items`. */
  count?: number;
  /** Replaces the generated meta. Pass an empty string to hide it. */
  meta?: string;
};

export type StepGroupHeaderState = StepState &
  ReturnType<typeof stepGroupWords> & { customMeta: boolean; controls: string | undefined };

type Slot<Public extends object = Record<never, never>> = SlotDefinition<
  StepGroupHeaderState,
  StepApi,
  BaseSlotProps,
  Public
>;

type HeaderSlots = {
  root: Slot;
  trigger: Slot;
  icon: Slot;
  title: Slot<{ title: string }>;
  meta: Slot<{ meta: string }>;
};

type HeaderPrimitive = ReturnType<
  typeof definePrimitive<StepGroupHeaderOptions, StepGroupHeaderState, StepApi, HeaderSlots>
>;

const controlsOf = (options: StepGroupHeaderOptions) => options.controls?.trim() || undefined;

const base = stepGroupDisclosure<StepGroupHeaderState, StepApi, StepGroupHeaderOptions>("step-group-header");

export const stepGroupHeaderPrimitive: HeaderPrimitive = definePrimitive<
  StepGroupHeaderOptions,
  StepGroupHeaderState,
  StepApi,
  HeaderSlots
>({
  name: "kind-step-group-header",
  ...base,
  options: {
    ...base.options,
    items: "value",
    kinds: "value",
    maxClauses: "number",
    current: "string",
    titleStyle: "string",
    count: "number",
    meta: "string",
    controls: "string",
  },
  state: (options) => {
    const state = base.state(options);
    return {
      ...state,
      ...stepGroupWords(options, state.status, state.open, options),
      customMeta: options.meta !== undefined,
      controls: controlsOf(options),
    };
  },
  sync: (options) => ({
    ...base.sync(options),
    customMeta: options.meta !== undefined,
    controls: controlsOf(options),
  }),
  api: (context) => {
    const api = base.api(context);
    const { store } = context;
    let { status, open } = store.get();
    const reword = (force = false) => {
      const next = store.get();
      if (!force && next.status === status && next.open === open) return;
      ({ status, open } = next);
      const options = context.options();
      const words = stepGroupWords(options, status, open, options);
      if (words.name !== next.name || words.title !== next.title || words.meta !== next.meta)
        store.set(words);
    };
    store.subscribe(() => reword());
    context.onOptions(() => queueMicrotask(() => reword(true)));
    return api;
  },
  slots: (slot) => {
    const { root, trigger, icon, title, meta } = base.slots(slot);
    return {
      root,
      trigger: slot({
        ...trigger,
        attrs: (state, part) => ({
          ...trigger.attrs?.(state, part),
          "aria-controls": state.controls,
          "aria-label": state.name,
        }),
      }),
      icon,
      title: slot<BaseSlotProps, { title: string }>({ ...title, state: (state) => ({ title: state.title }) }),
      meta: slot<BaseSlotProps, { meta: string }>({
        ...meta,
        present: (state) => state.meta !== "" || (!state.customMeta && state.stalled),
        state: (state) => ({ meta: state.meta }),
        attrs: (state, part) => ({
          ...meta.attrs?.(state, part),
          "data-step-group-custom-meta": state.customMeta ? "" : undefined,
        }),
      }),
    };
  },
});
