import type { MenuData } from "@ui-sdk/core/menu";
import { definePrimitive } from "../define-primitive.js";
import {
  type MenuBaseApi,
  type MenuBaseOptions,
  type MenuBaseSlots,
  type MenuBaseState,
  menuBase,
  menuItems,
} from "../menu-base.js";
import { WORDS } from "../words.js";

export type ConfirmationMoreOption = {
  id: string;
  label: string;
  disabled?: boolean;
};

export type ConfirmationMoreOptions = MenuBaseOptions & {
  options?: readonly ConfirmationMoreOption[];
  onSelect?: ((id: string, event?: Event) => void) | undefined;
};

export type ConfirmationMoreState = MenuBaseState & {
  options: readonly ConfirmationMoreOption[];
};

export type ConfirmationMoreApi = MenuBaseApi;

type ConfirmationMoreSlots = MenuBaseSlots<ConfirmationMoreState, ConfirmationMoreApi>;

export type ConfirmationMorePrimitive = ReturnType<
  typeof definePrimitive<
    ConfirmationMoreOptions,
    ConfirmationMoreState,
    ConfirmationMoreApi,
    ConfirmationMoreSlots
  >
>;

const NO_OPTIONS: readonly ConfirmationMoreOption[] = [];

const toData = (options: ConfirmationMoreOption[]): MenuData =>
  options.map(({ id, label, disabled }) => ({
    type: "item",
    value: id,
    label,
    ...(disabled !== undefined && { disabled }),
  }));

const base = menuBase<ConfirmationMoreOptions>({
  kind: "confirmation-more",
  label: WORDS.moreOptions,
  toData: (options) => toData([...(options.options ?? NO_OPTIONS)]),
  canOpen: ({ options }) => Boolean(options?.length),
  onAction: (id, { event }, context) => context.options().onSelect?.(id, event),
});

const own = (options: ConfirmationMoreOptions) => ({ options: options.options ?? NO_OPTIONS });

export const confirmationMorePrimitive: ConfirmationMorePrimitive = definePrimitive<
  ConfirmationMoreOptions,
  ConfirmationMoreState,
  ConfirmationMoreApi,
  ConfirmationMoreSlots
>({
  name: "kind-confirmation-more-menu",
  options: { ...base.options, options: "value", onSelect: "callback" },
  state: (options) => ({ ...base.state(options), ...own(options) }),
  sync: (options) => ({ ...base.sync(options), ...own(options) }),
  controlled: base.controlled,
  api: (context) => base.api(context),
  slots: (slot) => base.slots(slot),
  agent: {
    actions: ["open", "close"],
    items: (api) => menuItems(api.getItems()),
    closed: true,
  },
});
