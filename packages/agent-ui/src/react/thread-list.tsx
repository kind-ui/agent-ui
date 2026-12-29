"use client";

import {
  type ThreadListGridState,
  type ThreadListGroupState,
  type ThreadListInstructionsState,
  type ThreadListLinkState,
  type ThreadListMenuContentState,
  type ThreadListMetaState,
  type ThreadListPreviewState,
  type ThreadListRowIconState,
  type ThreadListSummaryState,
  type ThreadListTimeState,
  threadListPrimitive,
} from "@kind-ui/agent-ui/core";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@ui-sdk/react/hover-card";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, createContext, Fragment, memo, type ReactNode, useContext } from "react";
import {
  KindAlertDialog,
  KindAlertDialogBackdrop,
  KindAlertDialogContent,
  KindAlertDialogDescription,
  KindAlertDialogTitle,
} from "./internal/alert-dialog.js";
import { KindMenu, KindMenuContent, KindMenuItem, KindMenuItemIcon, kindIcon } from "./internal/menu.js";

const parts = createParts(threadListPrimitive, {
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

export type ThreadListProps = ComponentProps<typeof parts.Root>;

// Memoized, so it renders when the preview is blocked or unblocked, not with every change to the list.
const RootHoverCard = /* @__PURE__ */ memo(HoverCard);

/**
 * The threads as a navigation grid, grouped by pinned, the host's groups and date, or by what each run needs from the
 * person with `groupBy="status"`, with New chat above and one menu of Rename, Pin, Share, Archive and Delete for every
 * row. Any `children` replace the default parts.
 */
export function ThreadList({ children = DEFAULT_PARTS, ...props }: ThreadListProps) {
  return (
    <parts.Root {...props}>
      {(state) => (
        // Around the whole list: a trigger outside its Hover Card renders unconnected on the server, so hydration
        // would replace its link.
        <RootHoverCard controller={state.controller} disabled={state.disabled}>
          {typeof children === "function" ? children(state) : children}
        </RootHoverCard>
      )}
    </parts.Root>
  );
}

export type ThreadListNewProps = ComponentProps<typeof parts.New>;

/** Calls `onNew`. Reads "New chat" unless you pass children. Rendered only while `onNew` is set. */
export function ThreadListNew({ children = NEW_CHAT, ...props }: ThreadListNewProps) {
  return <parts.New {...props}>{children}</parts.New>;
}

export type ThreadListEmptyProps = ComponentProps<typeof parts.Empty>;

/** "Nothing is waiting on you." when grouped by status with nothing waiting or running, unless you pass children. */
export function ThreadListEmpty({ children = EMPTY, ...props }: ThreadListEmptyProps) {
  return <parts.Empty {...props}>{children}</parts.Empty>;
}

const EMPTY = ({ text }: { text: string }) => text;

/** Scrolls the rows, of which it renders only those in view. Holds a `ThreadListGrid` and a `ThreadListEnd`. */
export const ThreadListViewport = parts.Viewport;

export type ThreadListGridProps = ComponentProps<typeof parts.Grid>;

// The Hover Card each link joins, while `hoverPreview` is set.
const PreviewContext = createContext<ThreadListGridState["preview"]>(null);

/** A `ThreadListHeading`, `ThreadListRow` or `ThreadListFold` for each row in view, unless you pass children. */
export function ThreadListGrid({ children = DEFAULT_ROWS, ...props }: ThreadListGridProps) {
  return (
    <parts.Grid {...props}>
      {(state) => (
        <PreviewContext value={state.preview}>
          {typeof children === "function" ? children(state) : children}
        </PreviewContext>
      )}
    </parts.Grid>
  );
}

const DEFAULT_ROWS = ({ visible, rows }: ThreadListGridState) =>
  visible.map((item) => {
    const type = rows[item.index]?.type;
    if (type === "heading") return <ThreadListHeading key={item.key} value={item.key} />;
    if (type === "fold") return <ThreadListFold key={item.key} value={item.key} />;
    return <ThreadListRow key={item.key} value={item.key} />;
  });

export type ThreadListHeadingProps = ComponentProps<typeof parts.Heading>;

/**
 * A group's heading, by its row key, with its count when grouped by status, and with `collapsibleGroups` a
 * `ThreadListGroupToggle` holding them. Memoized, so rows that didn't change aren't rendered again.
 */
export const ThreadListHeading = memo(function ThreadListHeading(props: ThreadListHeadingProps) {
  return (
    <parts.Heading {...props}>
      <parts.HeadingCell value={props.value}>{HEADING}</parts.HeadingCell>
    </parts.Heading>
  );
});

const HEADING = (state: ThreadListGroupState) =>
  state.collapsible ? <ThreadListGroupToggle value={state.value} /> : GROUP_LABEL(state);

const GROUP_LABEL = ({ label, count }: ThreadListGroupState) => (
  <>
    {label}
    {count && (
      <>
        {" "}
        <span data-thread-list-count="">{count}</span>
      </>
    )}
  </>
);

const GROUP_TOGGLE = (state: ThreadListGroupState) => (
  <>
    <span data-thread-list-icon="chevron" aria-hidden="true" />
    {GROUP_LABEL(state)}
  </>
);

export type ThreadListGroupToggleProps = ComponentProps<typeof parts.GroupToggle>;

/**
 * Folds or unfolds a group's rows, by its heading's row key, with `collapsibleGroups`. A chevron, the group's words and
 * its count unless you pass children.
 */
export function ThreadListGroupToggle({ children = GROUP_TOGGLE, ...props }: ThreadListGroupToggleProps) {
  return <parts.GroupToggle {...props}>{children}</parts.GroupToggle>;
}

export type ThreadListFoldProps = ComponentProps<typeof parts.FoldRow>;

/**
 * The row after "Done"'s threads: "12 more done", which shows a page more, then "Show less". Memoized, as rows are.
 */
export const ThreadListFold = memo(function ThreadListFold(props: ThreadListFoldProps) {
  return (
    <parts.FoldRow {...props}>
      <parts.FoldCell value={props.value}>
        <parts.Fold value={props.value}>{FOLD}</parts.Fold>
      </parts.FoldCell>
    </parts.FoldRow>
  );
});

const FOLD = ({ label }: { label: string }) => (
  <>
    <span data-thread-list-icon="fold" aria-hidden="true" />
    {label}
  </>
);

export type ThreadListRowProps = Omit<ComponentProps<typeof parts.Row>, "children"> & {
  /**
   * What the link shows, a function of its `{ value, title }`. Define it once outside a render, so the row stays
   * memoized as the list scrolls.
   */
  children?: (state: ThreadListLinkState) => ReactNode;
};

/**
 * A thread's row, by its id: its link, which also opens the row's menu on a right-click or Shift+F10, how long ago it
 * changed, and its More button, or Unarchive in the archived view, which takes the time's place on hover and focus.
 * Memoized, so rows that didn't change aren't rendered again.
 */
export const ThreadListRow = memo(function ThreadListRow({ children, ...props }: ThreadListRowProps) {
  return (
    <parts.Row {...props}>
      <parts.LinkCell value={props.value}>
        <ThreadListLink value={props.value}>{children}</ThreadListLink>
        <parts.Editor value={props.value} type="text" />
        <parts.Time value={props.value}>{TIME}</parts.Time>
      </parts.LinkCell>
      <parts.MoreCell value={props.value}>
        <parts.More value={props.value} data-kind-icon-button="" data-kind-size="sm">
          {ELLIPSIS}
        </parts.More>
        <parts.Unarchive value={props.value}>{UNARCHIVE}</parts.Unarchive>
      </parts.MoreCell>
    </parts.Row>
  );
});

const TIME = ({ label }: ThreadListTimeState) => label;
const UNARCHIVE = ({ label }: { label: string }) => label;

export type ThreadListLinkProps = ComponentProps<typeof parts.Link>;

/**
 * A thread's link: its title and its one mark, then its second line, unless you pass children. With `hoverPreview`,
 * it opens the row's `ThreadListPreviewCard`.
 */
export function ThreadListLink({ children = DEFAULT_LINK, ...props }: ThreadListLinkProps) {
  const preview = useContext(PreviewContext);
  const link = <parts.Link {...props}>{children}</parts.Link>;
  return preview ? <HoverCardTrigger payload={props.value} render={link} /> : link;
}

const DEFAULT_LINK = ({ value, title, hasIcon, hasMeta }: ThreadListLinkState) => (
  <>
    {hasIcon && <ThreadListRowIcon value={value} />}
    <span data-thread-list-title="">{title}</span>
    {hasMeta && <ThreadListMeta value={value} />}
    <parts.Status value={value} />
    <parts.Unread value={value} />
    <parts.Summary value={value}>{SUMMARY}</parts.Summary>
  </>
);

export type ThreadListRowIconProps = ComponentProps<typeof parts.RowIcon>;

/**
 * Before a thread's title while it has an `icon`: the image at that URL unless you pass children, a function of
 * `{ value, icon }` that can turn a name into an icon, like a model's mark. Memoized, so a link that renders again
 * doesn't render it.
 */
export const ThreadListRowIcon = memo(function ThreadListRowIcon({
  children = ROW_ICON,
  ...props
}: ThreadListRowIconProps) {
  return <parts.RowIcon {...props}>{children}</parts.RowIcon>;
});

const ROW_ICON = ({ icon }: ThreadListRowIconState) => <img src={icon} alt="" />;

export type ThreadListMetaProps = ComponentProps<typeof parts.Meta>;

/** After a thread's title while it has `meta`: a badge for each, unless you pass children. Memoized, as the icon is. */
export const ThreadListMeta = memo(function ThreadListMeta({
  children = META,
  ...props
}: ThreadListMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
});

const META = ({ items }: ThreadListMetaState) =>
  items.map((item, index) => (
    <span key={index} data-kind-badge="">
      {item}
    </span>
  ));

const codePieces = (pieces: string[]) =>
  pieces.map((piece, index) =>
    index % 2 ? <code key={index}>{piece}</code> : <Fragment key={index}>{piece}</Fragment>,
  );

/** "Approval · Run `rm -rf dist`?": the lead, then the summary with its code. */
const SUMMARY = ({ lead, pieces }: ThreadListSummaryState) => (
  <>
    {lead}
    {lead && pieces.length > 0 && " · "}
    {codePieces(pieces)}
  </>
);

export type ThreadListInstructionsProps = ComponentProps<typeof parts.Instructions>;

/** How to move a pinned thread from the keyboard, said with its row. Rendered only while rows can be moved. */
export function ThreadListInstructions({ children = INSTRUCTIONS, ...props }: ThreadListInstructionsProps) {
  return <parts.Instructions {...props}>{children}</parts.Instructions>;
}

const INSTRUCTIONS = ({ text }: ThreadListInstructionsState) => text;

export type ThreadListPreviewCardProps = Omit<ComponentProps<typeof HoverCardContent>, "children"> & {
  /** What the card shows for the thread whose link opened it, by its id: a `ThreadListPreview` by default. */
  children?: (id: string) => ReactNode;
};

/** The one UI SDK Hover Card every row's link shares, with `hoverPreview`. Its props are `HoverCardContent`'s. */
export function ThreadListPreviewCard({ children = PREVIEW, ...props }: ThreadListPreviewCardProps) {
  return (
    <parts.PreviewCard>
      {({ anchor }) => (
        <HoverCardContent
          anchor={anchor}
          side="right"
          align="start"
          sideOffset={8}
          data-kind-popup=""
          {...props}
        >
          {({ payload }) => (typeof payload === "string" ? children(payload) : null)}
        </HoverCardContent>
      )}
    </parts.PreviewCard>
  );
}

const PREVIEW = (id: string) => <ThreadListPreview value={id} />;

export type ThreadListPreviewProps = ComponentProps<typeof parts.Preview>;

/** A thread's full title, status, time, summary and `preview`, unless you pass children. */
export function ThreadListPreview({ children = DEFAULT_PREVIEW, ...props }: ThreadListPreviewProps) {
  return <parts.Preview {...props}>{children}</parts.Preview>;
}

const DEFAULT_PREVIEW = ({ title, meta, summary, text }: ThreadListPreviewState) => (
  <>
    <span data-thread-list-preview="title">{title}</span>
    {meta && <span data-thread-list-preview="meta">{meta}</span>}
    {summary.length > 0 && <span data-thread-list-preview="summary">{codePieces(summary)}</span>}
    {text && <span data-thread-list-preview="text">{text}</span>}
  </>
);

export type ThreadListMenuProps = { children?: ReactNode };

/** UI SDK Menu, shared by every row, holding a `ThreadListMenuContent` unless you pass children. */
export function ThreadListMenu({ children = MENU_CONTENT }: ThreadListMenuProps) {
  return <parts.Menu>{(menu) => <KindMenu {...menu}>{children}</KindMenu>}</parts.Menu>;
}

export type ThreadListMenuContentProps = Omit<ComponentProps<typeof KindMenuContent>, "children"> & {
  /** The menu's items, a function of its thread and actions: a menu item for each action by default. */
  children?: (state: ThreadListMenuContentState) => ReactNode;
};

/**
 * UI SDK's `MenuContent` with Rename, Pin or Unpin, Move up and down, Share, your `rowActions`, Archive and Delete, as
 * set; Unarchive, your `rowActions` and Delete in the archived view.
 */
export function ThreadListMenuContent({ children = DEFAULT_ITEMS, ...props }: ThreadListMenuContentProps) {
  return (
    <parts.MenuContent>
      {(state) => (
        // Hidden from agents, which use the Thread List's own actions. Kept mounted, so Menu never shows up beside it.
        <KindMenuContent
          align="end"
          sideOffset={4}
          finalFocus={state.finalFocus}
          keepMounted
          data-agent-hidden=""
          {...props}
        >
          {children(state)}
        </KindMenuContent>
      )}
    </parts.MenuContent>
  );
}

const DEFAULT_ITEMS = ({ actions }: ThreadListMenuContentState) =>
  actions.map((action) => (
    <KindMenuItem
      key={action.value}
      value={action.value}
      data-destructive={action.destructive ? "" : undefined}
    >
      {action.icon === undefined ? (
        <span data-thread-list-icon={action.value} aria-hidden="true" />
      ) : (
        <KindMenuItemIcon>{kindIcon(action.icon)}</KindMenuItemIcon>
      )}
      {action.label}
    </KindMenuItem>
  ));

export type ThreadListDialogProps = { children?: ReactNode };

/**
 * The Alert Dialog Delete opens: "Delete chat?", the thread's title, and Cancel and Delete, unless you pass children
 * for the answers. Rendered only while `onDelete` is set and `confirmDelete` is on.
 */
export function ThreadListDialog({ children = DEFAULT_ANSWERS }: ThreadListDialogProps) {
  return (
    <parts.Dialog>
      {({ controller, dismissible, initialFocus, finalFocus, title, description }) => (
        <KindAlertDialog controller={controller} dismissible={dismissible}>
          <KindAlertDialogBackdrop />
          <KindAlertDialogContent initialFocus={initialFocus} finalFocus={finalFocus}>
            <KindAlertDialogTitle>{title}</KindAlertDialogTitle>
            <KindAlertDialogDescription>{description}</KindAlertDialogDescription>
            {children}
          </KindAlertDialogContent>
        </KindAlertDialog>
      )}
    </parts.Dialog>
  );
}

export type ThreadListDialogErrorProps = ComponentProps<typeof parts.DialogError>;

/** "Couldn't delete. Try again." after a delete fails, unless you pass children. */
export function ThreadListDialogError({
  children = "Couldn't delete. Try again.",
  ...props
}: ThreadListDialogErrorProps) {
  return <parts.DialogError {...props}>{children}</parts.DialogError>;
}

export type ThreadListDialogCancelProps = ComponentProps<typeof parts.DialogCancel>;

/** Closes the dialog. Reads "Cancel" unless you pass children. */
export function ThreadListDialogCancel({ children = "Cancel", ...props }: ThreadListDialogCancelProps) {
  return <parts.DialogCancel {...props}>{children}</parts.DialogCancel>;
}

export type ThreadListDialogDeleteProps = ComponentProps<typeof parts.DialogDelete>;

/** Calls `onDelete`. Reads "Delete" unless you pass children. */
export function ThreadListDialogDelete({ children = "Delete", ...props }: ThreadListDialogDeleteProps) {
  return <parts.DialogDelete {...props}>{children}</parts.DialogDelete>;
}

export type ThreadListEndProps = ComponentProps<typeof parts.End>;
const DEFAULT_THREAD_LIST_END_CHILDREN: ThreadListEndProps["children"] = ({ status }) =>
  status === "loading" ? (
    <>
      <span aria-hidden="true" data-status-mark="" data-status="running" />
      Loading more chats
    </>
  ) : (
    <>
      Couldn't load more chats
      <ThreadListRetry />
    </>
  );

/** After the rows while loading more: "Loading more chats", or "Couldn't load more chats" and Retry. */
export function ThreadListEnd({ children = DEFAULT_THREAD_LIST_END_CHILDREN, ...props }: ThreadListEndProps) {
  return <parts.End {...props}>{children}</parts.End>;
}

export type ThreadListRetryProps = ComponentProps<typeof parts.Retry>;

/** Calls `onLoadMore` again. Reads "Retry" unless you pass children. */
export function ThreadListRetry({ children = "Retry", ...props }: ThreadListRetryProps) {
  return <parts.Retry {...props}>{children}</parts.Retry>;
}

// Shared, so an update doesn't render the default parts' wrappers again.
const NEW_CHAT = (
  <>
    <span data-thread-list-icon="new" aria-hidden="true" />
    New chat
  </>
);
const ELLIPSIS = <span data-thread-list-icon="more" aria-hidden="true" />;
const MENU_CONTENT = <ThreadListMenuContent />;
const DEFAULT_ANSWERS = (
  <div data-thread-list-answers="">
    <ThreadListDialogError />
    <ThreadListDialogCancel />
    <ThreadListDialogDelete />
  </div>
);
const DEFAULT_PARTS = (
  <>
    <ThreadListNew />
    <ThreadListEmpty />
    <ThreadListViewport>
      <ThreadListGrid />
      <ThreadListEnd />
    </ThreadListViewport>
    <ThreadListMenu />
    <ThreadListDialog />
    <ThreadListInstructions />
    <ThreadListPreviewCard />
  </>
);
