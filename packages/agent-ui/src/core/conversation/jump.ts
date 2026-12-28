import { createFocusRecovery, type SlotDefinition } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import { type FollowController, followBinding, newMessages } from "./follow.js";

type Options = { followController?: FollowController };
type State = { following: boolean; unread: number };
type Api = {
  jump: () => void;
  bind: (el: HTMLElement, part: Parameters<ReturnType<typeof createFocusRecovery>["bind"]>[1]) => () => void;
};
type Slots = { root: SlotDefinition<State, Api, BaseSlotProps, { label: string }> };

const idle = { following: true, unread: 0 };
export const followJumpText = (unread: number) => (unread > 0 ? newMessages(unread) : "Jump to latest");

export const followJumpPrimitive: ReturnType<typeof definePrimitive<Options, State, Api, Slots>> =
  definePrimitive<Options, State, Api, Slots>({
    name: "kind-follow-jump",
    options: { followController: "value" },
    state: ({ followController }) => followController?.get() ?? idle,
    api: (context) => {
      let rebind: ((controller: FollowController | undefined) => void) | undefined;
      context.onOptions((options) => rebind?.(options.followController));
      return {
        jump: () => context.options().followController?.jump(),
        bind: (el, part) => {
          let current: FollowController | undefined;
          let unsubscribe: (() => void) | undefined;
          let unbind: (() => void) | undefined;
          const recovery = createFocusRecovery({
            fallback: () => current?.[followBinding]?.viewport,
          });
          const subscribe = (controller: FollowController | undefined) => {
            current = controller;
            unsubscribe?.();
            const update = () => {
              const { following, unread } = controller?.get() ?? idle;
              if (following) {
                unbind?.();
                unbind = undefined;
              } else {
                unbind ??= recovery.bind(el, part);
              }
              context.store.set({ following, unread });
            };
            unsubscribe = controller?.subscribe(update);
            update();
          };
          rebind = (controller) => {
            if (controller !== current) subscribe(controller);
          };
          subscribe(context.options().followController);
          return () => {
            rebind = undefined;
            unsubscribe?.();
            unbind?.();
          };
        },
      };
    },
    slots: (slot) => ({
      root: slot<BaseSlotProps, { label: string }>({
        role: "button",
        focus: "native",
        press: ({ api }) => api.jump(),
        attrs: ({ following, unread }) => ({
          type: "button",
          hidden: following ? "" : undefined,
          "aria-label": unread > 0 ? `Jump to latest, ${followJumpText(unread)}` : followJumpText(unread),
          "data-kind-button": "secondary",
        }),
        state: ({ unread }) => ({ label: followJumpText(unread) }),
        bind: (el, part) => part.api.bind(el, part),
      }),
    }),
  });
