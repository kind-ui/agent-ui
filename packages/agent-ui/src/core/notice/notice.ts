import type { SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createCopy } from "../clipboard.js";
import { definePrimitive } from "../define-primitive.js";
import {
  type NoticeApi as BaseApi,
  type NoticeOptions as BaseOptions,
  type NoticeState as BaseState,
  noticeBase,
} from "./base.js";

export type NoticeOptions = BaseOptions & {
  /** Shareable error details. Omit to hide the copy button. */
  copyText?: string;
};
export type NoticeState = BaseState & { copyText: string; copied: boolean };
export type NoticeApi = BaseApi & { copy: (() => Promise<boolean>) | undefined };

type Slot<Public extends object = Record<never, never>> = SlotDefinition<
  NoticeState,
  NoticeApi,
  BaseSlotProps,
  Public
>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type NoticePrimitive = ReturnType<
  typeof definePrimitive<
    NoticeOptions,
    NoticeState,
    NoticeApi,
    {
      root: Slot;
      icon: Slot;
      title: Slot<{ label: string }>;
      description: Slot;
      reset: Slot<{ text: string }>;
      actions: Slot;
      copy: Slot;
      dismiss: Slot;
    }
  >
>;

const base = noticeBase<NoticeState, NoticeApi, NoticeOptions>({ alertOnError: true });

export const noticePrimitive: NoticePrimitive = definePrimitive({
  name: "kind-notice",
  ...base,
  options: { ...base.options, copyText: "string" },
  state: (options): NoticeState => ({
    ...base.state(options),
    copyText: options.copyText ?? "",
    copied: false,
  }),
  sync: (options) => ({ ...base.sync(options), copyText: options.copyText ?? "" }),
  api: (context) => {
    const notice = base.api(context);
    const copy = createCopy(context);
    return {
      ...notice,
      get dismiss() {
        return notice.dismiss;
      },
      get copy() {
        const { copyText, variant } = context.store.get();
        return variant === "error" && copyText ? () => copy(copyText) : undefined;
      },
    };
  },
  slots: (slot) => ({
    ...base.slots(slot),
    copy: slot({
      role: "button",
      focus: "native",
      present: (state) => state.variant === "error" && state.copyText !== "",
      press: ({ api }) => api.copy?.(),
      attrs: (state) => ({
        type: "button",
        "data-notice-part": "copy",
        "data-kind-button": "",
        "data-kind-size": "sm",
        "data-copied": state.copied ? "" : undefined,
      }),
    }),
  }),
  agent: { actions: ["dismiss", "copy"] },
});
