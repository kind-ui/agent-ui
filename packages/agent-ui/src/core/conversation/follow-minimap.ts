import {
  createRovingFocus,
  definePrimitive as defineUiSdkPrimitive,
  type SlotDefinition,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../define-primitive.js";
import { type FollowController, followBinding } from "./follow.js";
import type { Minimap } from "./minimap.js";
import { scrollTopOf } from "./position.js";

export type TurnPreview = {
  /** The turn's first line, cut with an ellipsis in the card. */
  title: string;
  /** A muted line under the title, like the start of the reply. */
  excerpt?: string;
  /** When the turn was sent, an ISO date-time, shown as "Yesterday, 10:14 PM" in the page's time zone. */
  time?: string;
};

export type FollowMinimapTurn = {
  /** The row index passed to the host virtualizer. */
  index: number;
  /** The row's start, in pixels from the top of the scrollable content. */
  offset?: number;
  preview?: TurnPreview;
};

export type FollowMinimapOptions = {
  /** The controller connected to the host's viewport. Configure it with `scrollToIndex`. */
  followController?: FollowController;
  /** The navigable turns in conversation order. */
  turns?: readonly FollowMinimapTurn[];
};

type State = Record<never, never>;
type Api = { bind: (el: HTMLElement) => () => void; press: (event: PointerEvent) => void };
type Slots = { root: SlotDefinition<State, Api, BaseSlotProps, State> };

export const followMinimapPrimitive: ReturnType<
  typeof definePrimitive<FollowMinimapOptions, State, Api, Slots>
> = definePrimitive<FollowMinimapOptions, State, Api, Slots>({
  name: "kind-follow-minimap",
  options: { followController: "value", turns: "value" },
  state: () => ({}),
  api: (context) => {
    let minimap: Minimap | undefined;
    context.onOptions(() => minimap?.lines());
    return {
      bind: (el) => {
        let active = true;
        let unbind: (() => void) | undefined;
        void import("./minimap.js").then(
          ({ createFollowMinimap }) => {
            if (!active) return;
            minimap = createFollowMinimap(
              context.options,
              () => context.options().followController?.[followBinding],
              scrollTopOf,
              { definePrimitive: defineUiSdkPrimitive, createRovingFocus },
            );
            unbind = minimap.bind(el);
          },
          (error) => console.error("Could not load the turn minimap", error),
        );
        return () => {
          active = false;
          unbind?.();
          minimap?.destroy();
          minimap = undefined;
        };
      },
      press: (event) => minimap?.press(event),
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "toolbar",
      keys: { none: "The turn buttons handle navigation." },
      attrs: () => ({ "aria-label": "Conversation turns", "aria-orientation": "vertical" }),
      bind: (el, { api }) => api.bind(el),
      on: { pointerdown: (event, { api }) => api.press(event as PointerEvent) },
    }),
  }),
});
