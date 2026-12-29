import {
  type ComposerAttachmentsState,
  type ComposerInputState,
  type ComposerRootState,
  type ComposerSendMenuState,
  type ComposerSendMenuTriggerState,
  type ComposerSteerState,
  type ComposerTokenKinds,
  type ComposerTriggerMenuState,
  type ComposerTriggerRow,
  type ComposerTriggerSection,
  composerPrimitive,
} from "@kind-ui/agent-ui/core";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/vue/file-input";
import { MenuTrigger } from "@ui-sdk/vue/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/vue/popover";
import { createParts } from "@ui-sdk/vue/primitive";
import {
  type Token,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
} from "@ui-sdk/vue/token-input";
import {
  TriggerMenuGroup,
  TriggerMenuGroupLabel,
  TriggerMenuHint,
  TriggerMenuStatus,
} from "@ui-sdk/vue/trigger-menu";
import {
  Comment,
  defineComponent,
  Fragment,
  h,
  type PropType,
  type Slot,
  type SlotsType,
  type VNode,
  type VNodeChild,
} from "vue";
import { Attachments } from "./attachments.js";
import { KindMenu, KindMenuContent, KindMenuItem, KindMenuSeparator } from "./internal/menu.js";
import {
  KindTriggerMenu,
  KindTriggerMenuContent,
  KindTriggerMenuEmpty,
  KindTriggerMenuItem,
  KindTriggerMenuList,
} from "./internal/trigger-menu.js";

// `@ui-sdk/vue`'s `createParts` hands the primitive an emitter for every callback, whether or not anything listens, so
// `onStop`, whose presence puts Stop in Send's place while pending, is declared a function prop instead, which `@stop`
// binds. The generated root keeps `v-model` and `v-model:value`.
const primitive = Object.defineProperty(
  Object.assign((options: never) => composerPrimitive(options), composerPrimitive, {
    options: { ...composerPrimitive.options, onStop: "action" },
  }),
  "name",
  { value: composerPrimitive.name },
) as typeof composerPrimitive;

const parts = createParts(primitive, {
  root: "form",
  input: "div",
  "length-alert": "div",
  "trigger-menu": "div",
  "trigger-heading": "div",
  "trigger-back": "span",
  attachments: "div",
  submit: "button",
  steer: "button",
  "send-menu": "div",
  "send-menu-trigger": "span",
  controls: "div",
  "controls-more": "span",
  stop: "button",
  restored: "div",
  discard: "button",
  stash: "button",
  "restore-stash": "button",
});

// A part's slot state answers reads but lists no keys, so its objects are read key by key, never spread.
const fileInputProps = (fileInput: ComposerRootState["fileInput"]) => ({
  accept: fileInput.accept,
  maxSize: fileInput.maxSize,
  multiple: fileInput.multiple,
  disabled: fileInput.disabled,
  onValueChange: fileInput.onValueChange,
  onReject: fileInput.onReject,
  controller: fileInput.controller,
});

const tokenInputProps = (tokenInput: ComposerInputState["tokenInput"]) => ({
  controller: tokenInput.controller,
  defaultValue: tokenInput.defaultValue,
  submitShortcut: tokenInput.submitShortcut,
  disabled: tokenInput.disabled,
  codec: tokenInput.codec,
});

/**
 * A form whose content is a File Input drop zone: files attach by choosing, dropping, or pasting while focus is in it.
 * Name it with `aria-label`.
 */
export const Composer = defineComponent({
  name: "Composer",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        ...slots,
        default: ({ state }: { state: ComposerRootState }) =>
          h(FileInput, fileInputProps(state.fileInput), () =>
            h(FileInputDropzone, null, () => slots.default?.()),
          ),
      });
  },
}) as unknown as typeof parts.Root;

/**
 * The prompt, a Token Input. Attributes go to its editor: name it with `aria-label`. Put `ComposerTriggerMenu` in
 * its default slot. To cancel a key, like Enter, use `@keydown.capture`: the Token Input handles keys before a
 * bubbling listener runs.
 */
export const ComposerInput = defineComponent({
  name: "ComposerInput",
  inheritAttrs: false,
  props: { tokenKinds: Object as PropType<ComposerTokenKinds<VNodeChild>> },
  setup(props, { attrs, slots }) {
    const renderToken = ({ token }: { token: Token }) =>
      h(TokenInputToken, null, () => {
        const kind = props.tokenKinds?.[token.type];
        return [kind?.icon, kind?.render ? kind.render(token) : token.label, h(TokenInputTokenRemove)];
      });
    return () =>
      h(parts.Input, null, {
        render: slots.render,
        default: ({ state }: { state: ComposerInputState }) => [
          h(TokenInput, tokenInputProps(state.tokenInput), {
            default: () => [h(TokenInputEditor, attrs), slots.default?.()],
            token: renderToken,
          }),
          state.hasLengthLimit ? h(parts.LengthAlert) : null,
        ],
      });
  },
});

const triggerItem = (item: ComposerTriggerRow, renderItem?: (item: ComposerTriggerRow) => VNode[]) =>
  h(
    KindTriggerMenuItem,
    {
      key: item.value,
      value: item.value,
      label: item.label,
      "aria-label": item.label,
      title: item.description,
    },
    () =>
      renderItem?.(item) ?? [
        h("span", { "data-composer-trigger-label": "" }, item.label),
        item.description ? h("span", { "data-description": "" }, item.description) : null,
        item.category ? h("span", { "data-composer-category": "", "aria-hidden": "true" }) : null,
      ],
  );

/**
 * Suggests `mentions` after `@` and `commands` after `/` under their groups' headings; choosing one inserts a token.
 * A category lists its own items under its name, with Back.
 */
export const ComposerTriggerMenu = defineComponent({
  name: "ComposerTriggerMenu",
  inheritAttrs: false,
  slots: Object as SlotsType<{
    item?: (item: ComposerTriggerRow) => VNode[];
    render?: Slot;
  }>,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.TriggerMenu, null, {
        render: slots.render,
        default: ({ state }: { state: ComposerTriggerMenuState }) =>
          h(
            KindTriggerMenu,
            {
              triggers: state.triggers,
              editor: state.editor,
              controller: state.controller,
              onOpenChange: state.onOpenChange,
              onSelect: state.onSelect,
            },
            () => [
              h(TriggerMenuHint, { "data-composer-trigger-hint": "" }),
              h(TriggerMenuStatus, { "data-composer-trigger-status": "" }),
              h(KindTriggerMenuContent, { ...attrs, "data-composer-trigger-popup": "" }, () => [
                h(parts.TriggerHeading, null, {
                  default: ({ state: heading }: { state: { label: string } }) => [
                    h(parts.TriggerBack),
                    heading.label,
                  ],
                }),
                h(KindTriggerMenuEmpty, null, () => "No matches"),
                h(KindTriggerMenuList, null, {
                  default: ({ state: list }: { state: { items: unknown[] } }) =>
                    (list.items as (ComposerTriggerRow | ComposerTriggerSection)[]).map((entry) =>
                      "type" in entry
                        ? h(TriggerMenuGroup, { key: `group:${entry.label}` }, () => [
                            h(TriggerMenuGroupLabel, null, () => entry.label),
                            ...entry.items.map((item) => triggerItem(item, slots.item)),
                          ])
                        : triggerItem(entry, slots.item),
                    ),
                }),
              ]),
            ],
          ),
      });
  },
});

/** The draft's attachments or a list supplied by the host. */
export const ComposerAttachments = defineComponent({
  name: "ComposerAttachments",
  inheritAttrs: false,
  props: {
    items: Array as PropType<ComposerAttachmentsState["items"]>,
    onRemove: Function as PropType<ComposerAttachmentsState["onRemove"]>,
    onRetry: Function as PropType<ComposerAttachmentsState["onRetry"]>,
  },
  setup(props, { attrs, slots }) {
    return () =>
      h(
        parts.Attachments,
        { items: props.items, onRemove: props.onRemove, onRetry: props.onRetry },
        {
          render: slots.render,
          default: ({ state }: { state: ComposerAttachmentsState }) =>
            h(
              Attachments,
              {
                "aria-label": "Attachments",
                ...attrs,
                items: state.items,
                motion: state.motion,
                focusFallback: state.focusFallback,
                onRemove: state.onRemove,
                onRetry: state.onRetry,
              },
              // `#render` is the part's; the chips' slot is the Attachments'.
              slots.default ? { default: slots.default } : undefined,
            ),
        },
      );
  },
});

/** Opens the file picker. */
export const ComposerAttach = defineComponent({
  name: "ComposerAttach",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(FileInputTrigger, { "aria-label": "Attach files", ...attrs }, slots);
  },
});

/** Empties a restored draft and removes it from `draftStorage`. */
export const ComposerDiscard = parts.Discard;
export const ComposerStash = parts.Stash;
export const ComposerRestoreStash = parts.RestoreStash;

/** "Draft restored" with Discard, shown while a draft restored from `draftStorage` is still unedited. */
export const ComposerRestored = defineComponent({
  name: "ComposerRestored",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Restored, attrs, {
        ...slots,
        default:
          slots.default ?? (() => [h("span", "Draft restored"), h(ComposerDiscard, null, () => "Discard")]),
      });
  },
});

/** Sends the draft. Hidden while a turn runs or Stop shows. */
export const ComposerSubmit = parts.Submit;
/**
 * Shown in Send's place while a submission is pending or a turn is `running`, when the composer has `@stop`. Quiet
 * while Send shows beside it.
 */
export const ComposerStop = parts.Stop;

/** Send while a turn runs: "Steer" or "Queue" by `steerMode`, unless you fill the slot. */
export const ComposerSteer = defineComponent({
  name: "ComposerSteer",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Steer, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: ComposerSteerState }) => state.label),
      });
  },
}) as unknown as typeof parts.Steer;

const chevron = () => h("span", { "data-composer-chevron": "", "aria-hidden": "true" });

/** Opens Send's menu: UI SDK's `MenuTrigger`, a chevron unless you fill the slot. Attributes go to it. */
export const ComposerSendMenuTrigger = defineComponent({
  name: "ComposerSendMenuTrigger",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.SendMenuTrigger, null, {
        default: ({ state }: { state: ComposerSendMenuTriggerState }) =>
          // Hidden from agents, which use the composer's `steer`, `queue` and `stopAndSend`.
          h(
            MenuTrigger,
            {
              "aria-label": state["aria-label"],
              disabled: state.disabled,
              "data-agent-hidden": "",
              ...attrs,
            },
            { ...slots, default: slots.default ?? chevron },
          ),
      });
  },
});

const sendItems = (items: ComposerSendMenuState["items"]) =>
  items.map((item) =>
    h(Fragment, { key: item.value }, [
      item.value === "stop-and-send" ? h(KindMenuSeparator) : null,
      h(
        KindMenuItem,
        { value: item.value, label: item.label, "data-current": item.checked ? "" : undefined },
        () => [
          h("span", { "data-composer-check": "", "aria-hidden": "true" }),
          h("span", { "data-composer-send-text": "" }, [
            h("span", { "data-composer-send-label": "" }, item.label),
            h("span", { "data-composer-send-description": "" }, item.description),
          ]),
          item.shortcut ? h("kbd", { "data-composer-send-keys": "" }, item.shortcut) : null,
        ],
      ),
    ]),
  );

/**
 * Send and its menu while a turn runs, shown once there's text when the composer has `@steer`: Steer or Queue, and
 * a chevron offering Steer now, Queue for later and Stop and send, each with its keys. Put it beside `ComposerStop`.
 */
export const ComposerSendMenu = defineComponent({
  name: "ComposerSendMenu",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.SendMenu, attrs, {
        render: slots.render,
        default: ({ state }: { state: ComposerSendMenuState }) =>
          h(
            KindMenu,
            {
              controller: state.controller,
              open: state.open,
              onOpenChange: state.onOpenChange,
              onAction: state.onAction,
            },
            () =>
              slots.default?.() ?? [
                h(ComposerSteer),
                h(ComposerSendMenuTrigger),
                h(
                  KindMenuContent,
                  { align: "end", side: "top", sideOffset: 8, "data-composer-send-menu": "" },
                  () => sendItems(state.items),
                ),
              ],
          ),
      });
  },
});

// The slot's controls one by one, through the fragments `v-for` and `v-if` make.
const controlsOf = (nodes: VNode[]): VNode[] =>
  nodes.flatMap((node) =>
    node.type === Fragment ? controlsOf(node.children as VNode[]) : node.type === Comment ? [] : [node],
  );

/**
 * Your controls beside Attach, like a Model Control or an Approval Mode, in one row. When the row is too narrow, the
 * ones that don't fit move, from the end, into a popover that "More controls" opens.
 */
export const ComposerControls = defineComponent({
  name: "ComposerControls",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => {
      const items = controlsOf(slots.default?.() ?? []);
      const control = (item: VNode, index: number) =>
        h("span", { key: index, "data-composer-control": index }, [item]);
      return h(
        parts.Controls,
        { ...attrs, count: items.length },
        {
          default: ({ state }: { state: { shown: number } }) => [
            ...items.slice(0, state.shown).map(control),
            h(Popover, null, () => [
              h(parts.ControlsMore, null, {
                default: ({ state: more }: { state: { "aria-label": string } }) =>
                  h(PopoverTrigger, {
                    "aria-label": more["aria-label"],
                    "data-kind-icon-button": "",
                    "data-composer-more": "",
                  }),
              }),
              h(
                PopoverContent,
                {
                  keepMounted: true,
                  side: "top",
                  align: "end",
                  sideOffset: 8,
                  "data-kind-popup": "",
                  "data-composer-controls-menu": "",
                },
                () => items.slice(state.shown).map((item, index) => control(item, state.shown + index)),
              ),
            ]),
          ],
        },
      );
    };
  },
});
