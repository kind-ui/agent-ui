import type { PrimitiveContext, SlotFactory } from "@ui-sdk/core";
import { type StepApi, type StepBaseConfig, type StepOptions, type StepState, stepBase } from "./base.js";

export type LazyStepOptions = StepOptions & {
  /** Defer mounting the content until the step first opens. Read once at mount. */
  lazy?: boolean;
};

export type LazyStepState = StepState & { contentMounted: boolean | undefined };

export const lazyStepBase = <
  State extends LazyStepState = LazyStepState,
  Api extends StepApi = StepApi,
  Options extends LazyStepOptions = LazyStepOptions,
>(
  config?: StepBaseConfig<State, Options>,
) => {
  const base = stepBase<State, Api, Options>(config);
  return {
    ...base,
    options: { ...base.options, lazy: "boolean" } as const,
    state: (options: Options): LazyStepState => {
      const state = base.state(options);
      return { ...state, contentMounted: options.lazy ? state.open : undefined };
    },
    api: (context: PrimitiveContext<Options, LazyStepState, string>): StepApi => {
      const api = base.api(context);
      const { store } = context;
      if (store.get().contentMounted === false) {
        const unsubscribe = store.subscribe(() => {
          if (!store.get().open) return;
          unsubscribe();
          store.set({ contentMounted: true });
        });
      }
      return api;
    },
    slots: (slot: SlotFactory<State, Api>) => {
      const slots = base.slots(slot);
      return {
        ...slots,
        trigger: slot({
          ...slots.trigger,
          attrs: (state, part) => ({
            ...slots.trigger.attrs?.(state, part),
            ...(state.contentMounted === false && { "aria-controls": undefined }),
          }),
        }),
        content: slot({
          ...slots.content,
          present: (state) => state.contentMounted !== false,
        }),
      };
    },
  };
};
