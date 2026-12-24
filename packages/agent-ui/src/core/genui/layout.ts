import type {
  ButtonBlock,
  CardBlock,
  ImageBlock,
  ModalBlock,
  RowBlock,
  TabsBlock,
  TextBlock,
} from "./blocks.js";
import { isObject } from "./evaluate.js";
import type { NodeRef, NodeView, SurfaceTree } from "./tree.js";

// The agent sends structure, never spacing or emphasis, so both are read from the tree. A Column's gap belongs to
// the child under it and depends only on the two it separates: a child that streams in later never moves what's
// above it.

/** What a node's slot writes for `genui.css`, from where the node sits in the tree. */
export type NodeLayout = {
  attrs: Record<string, string>;
  /** A grid's column tracks, one per weighted cell of its rows. */
  columns?: string;
};

/** Where a container sits: which roles its children can take. */
type Place = {
  /** Its children are sections: it's not inside another Row, Column or List. */
  sections?: boolean | undefined;
  /** An Image that opens it runs to its card's edges. */
  opensCard?: boolean | undefined;
  /** Its button rows, or its forms, may hold the surface's primary action. */
  promotes?: "all" | "forms" | undefined;
  /** Its rows share a grid's columns. */
  grid?: boolean | undefined;
};

const BUTTONS = { default: "secondary", primary: "primary", borderless: "link" } as const;
const INLINE = ["Text", "Icon", "Image", "Button", "Modal", "Divider", "Row", "Column", "List"];
const FIELDS = ["TextField", "CheckBox", "ChoicePicker", "Slider", "DateTimeInput"];
/** The longest last value of a spread row that stays on one line. */
const FIGURE_LENGTH = 24;

export function layoutOf(
  tree: SurfaceTree,
  before: Readonly<Record<string, NodeLayout>>,
  settled: boolean,
): Readonly<Record<string, NodeLayout>> {
  const { nodes, root, surface } = tree;
  const layout: Record<string, NodeLayout> = {};
  let promoted: string | undefined;
  let marked = false;
  let changed = false;

  const dataOf = <Data>(ref: NodeRef) => (nodes[ref.key] as NodeView).data as Data;
  /** A container's children that take a place; media without a URL draws nothing. */
  const childrenOf = (ref: NodeRef) =>
    ((nodes[ref.key]?.data as RowBlock | undefined)?.children ?? []).filter((child) => {
      const view = nodes[child.key];
      const media = child.type === "Image" || child.type === "Video" || child.type === "AudioPlayer";
      return view && !(media && view.data && !(view.data as ImageBlock).url);
    });
  const isText = (ref: NodeRef) => ref.type === "Text";
  const isField = (ref: NodeRef) => FIELDS.includes(ref.type);
  const isStack = (ref: NodeRef) => isText(ref) || (ref.type === "Column" && childrenOf(ref).every(isText));
  const isImage = (ref: NodeRef, ...variants: ImageBlock["variant"][]) =>
    ref.type === "Image" && variants.includes(dataOf<ImageBlock>(ref)?.variant);
  const isFeature = (ref: NodeRef) => isImage(ref, "mediumFeature", "largeFeature", "header");
  const isBlock = (ref: NodeRef) => isField(ref) || isFeature(ref) || !INLINE.includes(ref.type);
  /** Whether a Row's children are blocks that need width, which stack on a narrow surface. */
  const laysOutBlocks = (children: NodeRef[]) =>
    children.filter((child) => isField(child) && child.type !== "CheckBox").length > 1 ||
    children.every((child) => isImage(child, "mediumFeature")) ||
    children.some((child) =>
      child.type === "Column" || child.type === "List"
        ? childrenOf(child).some(isBlock)
        : !isField(child) && !isImage(child, "mediumFeature") && isBlock(child),
    );

  /** The weights every row under `ref` gives its cells, when they agree: a table drawn from Rows. */
  const cellsOf = (ref: NodeRef): string | undefined => {
    const children = childrenOf(ref);
    if (ref.type === "Row") {
      const weights = children.map((child) => nodes[child.key]?.weight);
      return weights.length > 1 && weights.every(Boolean) && !laysOutBlocks(children)
        ? weights.join(" ")
        : undefined;
    }
    if (ref.type !== "Column" && ref.type !== "List") return undefined;
    const cells = children[0] && cellsOf(children[0]);
    return cells && children.every((child) => cellsOf(child) === cells) ? cells : undefined;
  };

  const placeColumn = (children: NodeRef[], { sections, opensCard, promotes, grid }: Place) => {
    let form = false;
    let submit: NodeRef | undefined;
    children.forEach((child, index) => {
      const attrs: Record<string, string> = {};
      const above = children[index - 1];
      if (above) {
        const stacked = isText(above) && isText(child);
        attrs["data-gap"] = stacked ? "1" : sections || isField(above) || isField(child) ? "4" : "3";
      }
      const opens = opensCard && !above;
      if (opens && isFeature(child)) attrs["data-bleed"] = "";
      if (form && child.type === "Button" && dataOf<ButtonBlock>(child)?.variant !== "borderless") {
        attrs["data-kind-size"] = "lg";
        submit ??= child;
      }
      form ||= isField(child);
      place(child, attrs, { opensCard: opens, promotes, grid });
    });
    if (promotes && submit) promoted = submit.key;
  };

  /** Places a Row's children and returns what the Row holds, which `genui.css` aligns and wraps by. */
  const placeRow = (children: NodeRef[], { justify }: RowBlock, { promotes }: Place) => {
    const buttons = children.filter((child) => child.type === "Button");
    const texts = children.filter(isText);
    const hasWords = (button: NodeRef) => dataOf<ButtonBlock>(button)?.child?.type !== "Icon";
    const links = buttons.filter((button) => {
      const variant = dataOf<ButtonBlock>(button)?.variant;
      // A lone plain button in a line of text is a text action, like "Sign up" after a question.
      const inline = buttons.length === 1 && texts.length > 0 && hasWords(button);
      return variant === "borderless" || (variant === "default" && inline);
    });
    const pills = buttons.filter((button) => !links.includes(button));
    const spread = justify === "spaceBetween";
    // Back and Continue: the link starts the row and the pills end it, on a line of their own too.
    const linkFirst = texts.length === 0 && children[0] !== undefined && links.includes(children[0]);
    const pillsEnd = (spread && texts.length > 0) || (linkFirst && (spread || justify === "start"));
    const captions =
      texts.length > 0 && texts.every((text) => dataOf<TextBlock>(text)?.variant === "caption");

    const main = pills.find(hasWords);
    if (promotes === "all" && main && buttons.length === children.length) promoted = main.key;
    for (const child of children) {
      const attrs: Record<string, string> = {};
      if (links.includes(child)) {
        attrs["data-kind-button"] = "link";
        if (captions) attrs["data-kind-size"] = "sm";
      } else if (pills.includes(child)) {
        if (texts.length > 0 && pills.length > 1) attrs["data-kind-size"] = "sm";
        if (pillsEnd && child === pills[0]) attrs["data-end"] = "";
      } else if (isText(child) && spread && child === children.at(-1)) {
        if (dataOf<TextBlock>(child)?.text.length <= FIGURE_LENGTH) attrs["data-figure"] = "";
      }
      place(child, attrs, { promotes });
    }
    if (children.length > 0 && laysOutBlocks(children)) return "layout";
    if (texts.length > 0 && pills.length > 1) return "actions";
    const lead = children.find((child) => !isText(child));
    if (lead && (lead.type === "Icon" || lead.type === "Image" || lead.type === "CheckBox")) return "lead";
    if (children.filter((child) => child.type === "Column").length > 1) return "columns";
    return children.every((child) => isStack(child) || links.includes(child)) ? "text" : "center";
  };

  const place = (ref: NodeRef, attrs: Record<string, string> = {}, at: Place = {}) => {
    const own: NodeLayout = { attrs };
    layout[ref.key] = own;
    const view = nodes[ref.key];
    if (!view?.data) return;
    // One primary per surface, so a template's repeated buttons take none.
    const template = isObject(surface.components.get(tree.node(ref.key)?.componentId ?? "")?.props.children);
    const promotes = template ? undefined : at.promotes;
    const cells = at.grid || ref.type === "Row" ? undefined : cellsOf(ref);
    const grid = at.grid || cells !== undefined;
    let flow: string | undefined;
    switch (ref.type) {
      case "Column":
        placeColumn(childrenOf(ref), { ...at, promotes, grid });
        break;
      case "Row":
        flow = placeRow(childrenOf(ref), view.data as RowBlock, { promotes });
        break;
      case "List":
        for (const child of childrenOf(ref)) place(child, {}, { grid });
        break;
      case "Tabs":
        for (const { child } of (view.data as TabsBlock).tabs)
          if (child) place(child, {}, { sections: true });
        break;
      case "Modal": {
        const { trigger, content } = view.data as ModalBlock;
        if (trigger) place(trigger);
        if (content) place(content, {}, { sections: true });
        break;
      }
      case "Card": {
        const { child } = view.data as CardBlock;
        const inside = ref === root ? "all" : at.promotes && "forms";
        if (child) place(child, {}, { sections: true, opensCard: true, promotes: inside });
        break;
      }
      case "Button": {
        const { child, variant } = view.data as ButtonBlock;
        marked ||= variant === "primary";
        attrs["data-kind-button"] ??= BUTTONS[variant];
        if (child) place(child);
      }
    }
    if (cells) own.columns = cells.replace(/\S+/g, "minmax(min-content, $&fr)");
    if (grid) flow = cells ? "grid" : "subgrid";
    if (flow) attrs["data-flow"] = flow;
  };

  if (root) place(root, {}, { sections: true, promotes: "forms" });
  // Primary promotion: a surface that marks no primary button gets one, once its last button row has arrived.
  // Delete this line and `promotes` to render only what the agent marked.
  if (settled && !marked && promoted) (layout[promoted] as NodeLayout).attrs["data-kind-button"] = "primary";

  for (const key in layout) {
    const last = Object.hasOwn(before, key) ? before[key] : undefined;
    if (last && JSON.stringify(last) === JSON.stringify(layout[key])) layout[key] = last;
    else changed = true;
  }
  return changed || Object.keys(before).length !== Object.keys(layout).length ? layout : before;
}
