import {
  type MenuPartState,
  type ThreadListDialogState,
  type ThreadListGridState,
  type ThreadListGroupState,
  type ThreadListInstructionsState,
  type ThreadListLinkState,
  type ThreadListMenuContentState,
  type ThreadListMetaState,
  type ThreadListPreviewCardState,
  type ThreadListPreviewState,
  type ThreadListRowIconState,
  type ThreadListState,
  type ThreadListSummaryState,
  type ThreadListTimeState,
  threadListPrimitive,
} from "@kind-ui/agent-ui/core";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@ui-sdk/vue/hover-card";
import { createParts } from "@ui-sdk/vue/primitive";
import {
  type Component,
  defineComponent,
  h,
  type InjectionKey,
  inject,
  provide,
  type Slots,
  type SlotsType,
  shallowRef,
  type VNode,
  type VNodeChild,
} from "vue";
import {
  KindAlertDialog,
  KindAlertDialogBackdrop,
  KindAlertDialogContent,
  KindAlertDialogDescription,
  KindAlertDialogTitle,
} from "./internal/alert-dialog.js";
import {
  KindMenu,
  KindMenuContent,
  KindMenuItem,
  KindMenuItemIcon,
  kindIcon,
  menuProps,
} from "./internal/menu.js";

// `@ui-sdk/vue`'s `createParts` hands the primitive an emitter for every callback, whether or not anything listens, so
// the callbacks whose presence offers an action (New chat, the menu's items, `select`, loading more, moving) are
// declared function props instead, which `@select`, `@new`, `@pin-change`, `@share`, `@load-more` and `@reorder` bind.
const primitive = Object.defineProperty(
  Object.assign((options: never) => threadListPrimitive(options), threadListPrimitive, {
    options: {
      ...threadListPrimitive.options,
      onSelect: "action",
      onNew: "action",
      onPinChange: "action",
      onShare: "action",
      onLoadMore: "action",
      onReorder: "action",
    },
  }),
  "name",
  { value: threadListPrimitive.name },
) as typeof threadListPrimitive;

const parts = createParts(primitive, {
  root: "nav",
  new: "button",
  viewport: "div",
  grid: "div",
  heading: "div",
  "heading-cell": "div",
  "group-toggle": "button",
  row: "div",
  "link-cell": "div",
  link: "a",
  "row-icon": "span",
  meta: "span",
  status: "span",
  unread: "span",
  summary: "span",
  time: "span",
  editor: "input",
  "more-cell": "div",
  more: "button",
  unarchive: "button",
  "fold-row": "div",
  "fold-cell": "div",
  fold: "button",
  empty: "p",
  menu: "div",
  "menu-content": "div",
  dialog: "div",
  "dialog-error": "span",
  "dialog-cancel": "button",
  "dialog-delete": "button",
  end: "div",
  retry: "button",
  instructions: "span",
  "preview-card": "div",
  preview: "div",
});

// A part with default children, unless the host passes its own default slot.
const withDefault = <Part extends object>(
  name: string,
  part: Part,
  children: (scope: { state: never }) => VNodeChild,
): Part =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(part, attrs, { ...slots, default: slots.default ?? children } as Slots);
    },
  }) as unknown as Part;

// Slots a row's parts hand each other only read the row's `value` and the part's own state, so they're marked stable:
// a part that renders again, for its own state, doesn't render the parts inside it again, as React's elements don't.
const stable = (render: (scope: { state: never }) => VNodeChild) =>
  ({ default: render, $stable: true }) as unknown as Slots;

/** Scrolls the rows, of which it renders only those in view. Holds a `ThreadListGrid` and a `ThreadListEnd`. */
export const ThreadListViewport = parts.Viewport;

/** Calls `onNew`. Reads "New chat" unless you pass a slot. Rendered only while `@new` is bound. */
export const ThreadListNew = withDefault("ThreadListNew", parts.New, () => [
  h("span", { "data-thread-list-icon": "new", "aria-hidden": "true" }),
  "New chat",
]);

/** "Nothing is waiting on you." when grouped by status with nothing waiting or running, unless you pass a slot. */
export const ThreadListEmpty = withDefault(
  "ThreadListEmpty",
  parts.Empty,
  ({ state }: { state: { text: string } }) => state.text,
);

const groupLabel = ({ state }: { state: { label: string; count: string } }) =>
  state.count ? [state.label, " ", h("span", { "data-thread-list-count": "" }, state.count)] : state.label;

const groupToggle = ({ state }: { state: ThreadListGroupState }): VNodeChild => [
  h("span", { "data-thread-list-icon": "chevron", "aria-hidden": "true" }),
  groupLabel({ state }),
];

/**
 * Folds or unfolds a group's rows, by its heading's row key, with `collapsibleGroups`. A chevron, the group's words and
 * its count unless you pass a slot, which gets `{ state: { value, group, label, count, collapsible, collapsed } }`.
 */
export const ThreadListGroupToggle = withDefault(
  "ThreadListGroupToggle",
  parts.GroupToggle,
  groupToggle as never,
);

const heading = ({ state }: { state: ThreadListGroupState }) =>
  state.collapsible ? h(ThreadListGroupToggle, { value: state.value }) : groupLabel({ state });

/**
 * A group's heading, by its row key, with its count when grouped by status, and with `collapsibleGroups` a
 * `ThreadListGroupToggle` holding them. A Vue component updates only when its props change, as React's `memo` does.
 */
export const ThreadListHeading = defineComponent({
  name: "ThreadListHeading",
  inheritAttrs: false,
  props: { value: { type: String, required: true } },
  slots: Object as SlotsType<{ render?: Record<string, unknown> }>,
  setup(props, { attrs, slots }) {
    return () => {
      const cell = () => h(parts.HeadingCell, { value: props.value }, stable(heading));
      // A host's `#render` slot may change, so the heading renders again with it.
      return h(
        parts.Heading,
        { ...attrs, value: props.value },
        slots.render ? { default: cell, render: slots.render } : stable(cell),
      );
    };
  },
});

const fold = ({ state }: { state: { label: string } }) => [
  h("span", { "data-thread-list-icon": "fold", "aria-hidden": "true" }),
  state.label,
];

/**
 * The row after "Done"'s threads: "12 more done", which shows a page more, then "Show less". A Vue component updates
 * only when its props change, as React's `memo` does.
 */
export const ThreadListFold = defineComponent({
  name: "ThreadListFold",
  inheritAttrs: false,
  props: { value: { type: String, required: true } },
  setup(props, { attrs }) {
    return () =>
      h(
        parts.FoldRow,
        { ...attrs, value: props.value },
        stable(() =>
          h(
            parts.FoldCell,
            { value: props.value },
            stable(() => h(parts.Fold, { value: props.value }, stable(fold))),
          ),
        ),
      );
  },
});

const codePieces = (pieces: string[]) => pieces.map((piece, index) => (index % 2 ? h("code", piece) : piece));

const summary = ({ state }: { state: ThreadListSummaryState }) => {
  const pieces = codePieces(state.pieces);
  if (!state.lead) return pieces;
  return pieces.length > 0 ? [state.lead, " · ", ...pieces] : state.lead;
};

const rowIcon = ({ state }: { state: ThreadListRowIconState }) => h("img", { src: state.icon, alt: "" });

/**
 * Before a thread's title while it has an `icon`: the image at that URL unless you pass a slot, which gets
 * `{ state: { value, icon } }` and can turn a name into an icon, like a model's mark.
 */
export const ThreadListRowIcon = withDefault("ThreadListRowIcon", parts.RowIcon, rowIcon as never);

const meta = ({ state }: { state: ThreadListMetaState }) =>
  state.items.map((item, index) => h("span", { key: index, "data-kind-badge": "" }, item));

/** After a thread's title while it has `meta`: a badge for each, unless you pass a slot, which gets `{ state: { items } }`. */
export const ThreadListMeta = withDefault("ThreadListMeta", parts.Meta, meta as never);

const linkContent = ({ state }: { state: ThreadListLinkState }) => [
  h(ThreadListRowIcon, { value: state.value }),
  h("span", { "data-thread-list-title": "" }, state.title),
  h(ThreadListMeta, { value: state.value }),
  h(parts.Status, { value: state.value }),
  h(parts.Unread, { value: state.value }),
  h(parts.Summary, { value: state.value }, stable(summary)),
];

// The Hover Card each link joins, while `hoverPreview` is set.
type PreviewController = ThreadListGridState["preview"];
const PREVIEW: InjectionKey<() => PreviewController> = Symbol("kind-thread-list-preview");

/**
 * A thread's link: its title and its one mark, then its second line, unless you pass a slot. With `hoverPreview`, it
 * opens the row's `ThreadListPreviewCard`.
 */
export const ThreadListLink = defineComponent({
  name: "ThreadListLink",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const preview = inject(PREVIEW, undefined);
    const link = (extra?: Record<string, unknown>) =>
      h(
        parts.Link,
        { ...attrs, ...extra } as never,
        {
          ...slots,
          default: slots.default ?? linkContent,
        } as Slots,
      );
    return () => {
      const controller = preview?.();
      if (!controller) return link();
      return h(
        HoverCardTrigger as Component,
        // The host's attributes go through the trigger, which merges its listeners with theirs.
        { ...attrs, controller, payload: attrs.value },
        {
          render: ({ props }: { props: Record<string, unknown> }) => [link(props)],
        },
      );
    };
  },
}) as unknown as typeof parts.Link;

const ellipsis = () => h("span", { "data-thread-list-icon": "more", "aria-hidden": "true" });
const time = ({ state }: { state: ThreadListTimeState }) => state.label;
const unarchive = ({ state }: { state: { label: string } }) => state.label;

/**
 * A thread's row, by its id: its link, which also opens the row's menu on a right-click or Shift+F10, how long ago it
 * changed, and its More button, or Unarchive in the archived view, which takes the time's place on hover and focus. The default slot, given
 * `{ state: { value, title } }`, replaces what the link shows. A Vue component updates only when its props change,
 * as React's `memo` does; a slot passed from a render function counts as a change, so leave it out of rows you
 * render in bulk, or mark it `$stable`.
 */
export const ThreadListRow = defineComponent({
  name: "ThreadListRow",
  inheritAttrs: false,
  props: { value: { type: String, required: true } },
  slots: Object as SlotsType<{ default?: { state: ThreadListLinkState }; render?: Record<string, unknown> }>,
  setup(props, { attrs, slots }) {
    return () => {
      const value = props.value;
      const link = slots.default;
      // A host's link slot may change, so the parts that lead to it render again with it.
      const toLink = link ? (render: () => VNodeChild) => ({ default: render }) : stable;
      const row = (render: () => VNodeChild) =>
        slots.render ? { default: render, render: slots.render } : toLink(render);
      return h(
        parts.Row,
        { ...attrs, value },
        row(() => [
          h(
            parts.LinkCell,
            { value },
            toLink(() => [
              h(
                ThreadListLink,
                { value },
                link
                  ? {
                      default: ({ state }: { state: ThreadListLinkState }) =>
                        link({
                          state: {
                            value: state.value,
                            title: state.title,
                            hasIcon: state.hasIcon,
                            hasMeta: state.hasMeta,
                          },
                        }),
                    }
                  : undefined,
              ),
              h(parts.Editor, { value, type: "text" }),
              h(parts.Time, { value }, stable(time)),
            ]),
          ),
          h(
            parts.MoreCell,
            { value },
            stable(() => [
              h(parts.More, { value, "data-kind-icon-button": "", "data-kind-size": "sm" }, stable(ellipsis)),
              h(parts.Unarchive, { value }, stable(unarchive)),
            ]),
          ),
        ]),
      );
    };
  },
});

const rows = ({ state }: { state: ThreadListGridState }) =>
  state.visible.map((item) => {
    const type = state.rows[item.index]?.type;
    if (type === "heading") return h(ThreadListHeading, { key: item.key, value: item.key });
    if (type === "fold") return h(ThreadListFold, { key: item.key, value: item.key });
    return h(ThreadListRow, { key: item.key, value: item.key });
  });

/**
 * A `ThreadListHeading`, `ThreadListRow` or `ThreadListFold` for each row in view, unless you pass a slot, which gets
 * `{ state }`.
 */
export const ThreadListGrid = defineComponent({
  name: "ThreadListGrid",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    // A ref, since reading the slot's state would render every link on each of the grid's updates.
    const preview = shallowRef<PreviewController>(null);
    provide(PREVIEW, () => preview.value);
    const children = (scope: { state: ThreadListGridState }) => {
      preview.value = scope.state.preview;
      return slots.default ? slots.default(scope) : rows(scope as never);
    };
    return () => h(parts.Grid, attrs as never, { ...slots, default: children } as unknown as Slots);
  },
}) as unknown as typeof parts.Grid;

const items = (state: ThreadListMenuContentState) =>
  state.actions.map((action) =>
    h(
      KindMenuItem,
      {
        key: action.value,
        value: action.value,
        "data-destructive": action.destructive ? "" : undefined,
      },
      () => [
        action.icon === undefined
          ? h("span", { "data-thread-list-icon": action.value, "aria-hidden": "true" })
          : h(KindMenuItemIcon, null, () => kindIcon(action.icon)),
        action.label,
      ],
    ),
  );

/**
 * UI SDK's `MenuContent` with Rename, Pin or Unpin, Move up and down, Share, your `rowActions`, Archive and Delete, as
 * set (Unarchive, your `rowActions` and Delete in the archived view). A default slot,
 * given `{ state: { finalFocus, thread, actions } }`, replaces the items. Attributes go to the `MenuContent`.
 */
export const ThreadListMenuContent = defineComponent({
  name: "ThreadListMenuContent",
  inheritAttrs: false,
  slots: Object as SlotsType<{
    default?: { state: ThreadListMenuContentState };
    render?: Record<string, unknown>;
  }>,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.MenuContent, null, {
        default: ({ state }: { state: ThreadListMenuContentState }) => {
          const plain = { finalFocus: state.finalFocus, thread: state.thread, actions: state.actions };
          // Hidden from agents, which use the Thread List's own actions. Kept mounted, so Menu never shows up beside it.
          return h(
            KindMenuContent,
            {
              align: "end",
              sideOffset: 4,
              finalFocus: plain.finalFocus,
              keepMounted: true,
              "data-agent-hidden": "",
              ...attrs,
            },
            {
              default: () => (slots.default ? slots.default({ state: plain }) : items(plain)),
              render: slots.render,
            },
          );
        },
      });
  },
});

/** How to move a pinned thread from the keyboard, said with its row. Rendered only while rows can be moved. */
export const ThreadListInstructions = withDefault(
  "ThreadListInstructions",
  parts.Instructions,
  ({ state }: { state: ThreadListInstructionsState }) => state.text,
);

const previewContent = ({ state }: { state: ThreadListPreviewState }) => [
  h("span", { "data-thread-list-preview": "title" }, state.title),
  state.meta ? h("span", { "data-thread-list-preview": "meta" }, state.meta) : null,
  state.summary.length
    ? h("span", { "data-thread-list-preview": "summary" }, codePieces(state.summary))
    : null,
  state.text ? h("span", { "data-thread-list-preview": "text" }, state.text) : null,
];

/** A thread's full title, status, time, summary and `preview`, unless you pass a slot. */
export const ThreadListPreview = withDefault("ThreadListPreview", parts.Preview, previewContent);

/**
 * The one UI SDK Hover Card every row's link shares, with `hoverPreview`. A default slot, given the thread's `{ id }`,
 * replaces the `ThreadListPreview`. Attributes go to the `HoverCardContent`.
 */
export const ThreadListPreviewCard = defineComponent({
  name: "ThreadListPreviewCard",
  inheritAttrs: false,
  slots: Object as SlotsType<{ default?: { id: string }; render?: Record<string, unknown> }>,
  setup(_, { attrs, slots }) {
    const content = ({ state }: { state: { payload?: unknown } }) => {
      const id = state.payload;
      if (typeof id !== "string") return null;
      return slots.default ? slots.default({ id }) : h(ThreadListPreview, { value: id });
    };
    return () =>
      h(parts.PreviewCard, null, {
        default: ({ state }: { state: ThreadListPreviewCardState }) =>
          h(HoverCard as Component, { controller: state.controller, disabled: state.disabled }, () =>
            h(
              HoverCardContent as Component,
              {
                anchor: state.anchor,
                side: "right",
                align: "start",
                sideOffset: 8,
                "data-kind-popup": "",
                ...attrs,
              },
              { default: content, render: slots.render } as Slots,
            ),
          ),
      });
  },
});

/** UI SDK Menu, shared by every row, holding a `ThreadListMenuContent` unless you pass a slot. */
export const ThreadListMenu = defineComponent({
  name: "ThreadListMenu",
  slots: Object as SlotsType<{ default?: () => VNode[] }>,
  setup(_, { slots }) {
    return () =>
      h(parts.Menu, null, {
        default: ({ state }: { state: MenuPartState }) =>
          h(KindMenu, menuProps(state), { default: slots.default ?? (() => h(ThreadListMenuContent)) }),
      });
  },
});

/** "Couldn't delete. Try again." after a delete fails, unless you pass a slot. */
export const ThreadListDialogError = withDefault(
  "ThreadListDialogError",
  parts.DialogError,
  () => "Couldn't delete. Try again.",
);

/** Closes the dialog. Reads "Cancel" unless you pass a slot. */
export const ThreadListDialogCancel = withDefault(
  "ThreadListDialogCancel",
  parts.DialogCancel,
  () => "Cancel",
);

/** Calls `onDelete`. Reads "Delete" unless you pass a slot. */
export const ThreadListDialogDelete = withDefault(
  "ThreadListDialogDelete",
  parts.DialogDelete,
  () => "Delete",
);

const answers = () =>
  h("div", { "data-thread-list-answers": "" }, [
    h(ThreadListDialogError),
    h(ThreadListDialogCancel),
    h(ThreadListDialogDelete),
  ]);

/**
 * The Alert Dialog Delete opens: "Delete chat?", the thread's title, and Cancel and Delete, unless you pass a slot for
 * the answers. Rendered only while `onDelete` is set and `confirmDelete` is on.
 */
export const ThreadListDialog = defineComponent({
  name: "ThreadListDialog",
  slots: Object as SlotsType<{ default?: () => VNode[] }>,
  setup(_, { slots }) {
    return () =>
      h(parts.Dialog, null, {
        default: ({ state }: { state: ThreadListDialogState }) =>
          h(KindAlertDialog, { controller: state.controller, dismissible: state.dismissible }, () => [
            h(KindAlertDialogBackdrop),
            h(
              KindAlertDialogContent,
              { initialFocus: state.initialFocus, finalFocus: state.finalFocus },
              () => [
                h(KindAlertDialogTitle, null, () => state.title),
                h(KindAlertDialogDescription, null, () => state.description),
                slots.default ? slots.default() : answers(),
              ],
            ),
          ]),
      });
  },
});

/** Calls `onLoadMore` again. Reads "Retry" unless you pass a slot. */
export const ThreadListRetry = withDefault("ThreadListRetry", parts.Retry, () => "Retry");

/** After the rows while loading more: "Loading more chats", or "Couldn't load more chats" and Retry. */
export const ThreadListEnd = withDefault(
  "ThreadListEnd",
  parts.End,
  ({ state }: { state: { status: ThreadListState["loadStatus"] } }) =>
    state.status === "loading"
      ? [
          h("span", { "aria-hidden": "true", "data-status-mark": "", "data-status": "running" }),
          "Loading more chats",
        ]
      : ["Couldn't load more chats", h(ThreadListRetry)],
);

const defaultParts = () => [
  h(ThreadListNew),
  h(ThreadListEmpty),
  h(
    ThreadListViewport,
    null,
    stable(() => [h(ThreadListGrid), h(ThreadListEnd)]),
  ),
  h(ThreadListMenu),
  h(ThreadListDialog),
  h(ThreadListInstructions),
  h(ThreadListPreviewCard),
];

/**
 * The threads as a navigation grid, grouped by pinned, the host's groups and date, or by what each run needs from the
 * person with `groupBy="status"`, with New chat above and one menu of Rename, Pin, Share, Archive and Delete for every
 * row. A default slot replaces the default parts.
 */
export const ThreadList = withDefault("ThreadList", parts.Root, defaultParts);
