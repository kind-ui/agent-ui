import type { Root } from "mdast";
import type { Flow, MdNode } from "./ast.js";

export interface Parsed {
  flow: Flow[];
  /** Where the block's last row, item or fenced line starts: text added after it changes nothing before it. */
  tail?: number | undefined;
}

export function tailOf(text: string, tree: Root): number | undefined {
  const [block] = tree.children;
  if (!block || tree.children.length > 1 || block.position?.start.offset !== 0) return undefined;
  let tail: number | undefined;
  if (block.type === "list" || (block.type === "table" && block.children.length > 1)) {
    tail = block.children.at(-1)?.position?.start.offset;
  } else if (block.type === "code") {
    tail = text.lastIndexOf("\n") + 1;
  }
  return !tail || text[tail - 1] === "\n" ? tail : undefined;
}

function onlyNode([root, ...rest]: Flow[]): MdNode | undefined {
  if (root?.type !== "root" || rest.length > 0 || root.children.length > 1) return undefined;
  return root.children[0];
}

const firstLines = (text: string, count: number) => `${text.split("\n", count).join("\n")}\n`;

const markerAt = (text: string, item: number) => /^\d*(.)/.exec(text.slice(item, item + 12))?.[1];

/** Parses only what follows the previous tail, or gives nothing when the result could differ from a full parse. */
export function extend(
  previous: Parsed & { text: string },
  text: string,
  parse: (text: string) => Parsed,
): Parsed | undefined {
  const { tail } = previous;
  const block = onlyNode(previous.flow);
  if (!tail || !block || text.length === tail || !text.startsWith(previous.text.slice(0, tail))) {
    return undefined;
  }

  // A definition changes references in the rows or items before it.
  if (block.type !== "code" && (text.includes("]:") || previous.text.includes("]:"))) return undefined;

  let head = "";
  if (block.type === "table") head = firstLines(text, 2);
  else if (block.type === "code" && block.open && /^ {0,3}[`~]/.test(text)) head = firstLines(text, 1);
  else if (block.type !== "list") return undefined;
  else if (markerAt(text, tail) !== markerAt(previous.text, tail)) return undefined;

  const parsed = parse(head + text.slice(tail));
  const added = onlyNode(parsed.flow);
  let node: MdNode;
  if (block.type === "table" && added?.type === "table") {
    node = {
      ...block,
      markdown: [...block.markdown.split("\n").slice(0, -1), ...added.markdown.split("\n").slice(2)].join(
        "\n",
      ),
      children: [...block.children.slice(0, -1), ...added.children.slice(1)],
    };
  } else if (block.type === "list" && added?.type === "list" && added.ordered === block.ordered) {
    node = { ...block, children: [...block.children.slice(0, -1), ...added.children] };
  } else if (block.type === "code" && added?.type === "code" && added.open) {
    // A fence's value leaves out its last line ending.
    const earlier =
      tail === previous.text.length && tail > head.length
        ? `${block.value}\n`
        : block.value.slice(0, block.value.lastIndexOf("\n") + 1);
    node = { ...block, value: earlier + added.value };
  } else return undefined;

  return {
    flow: [{ type: "root", children: [node] }],
    tail: parsed.tail === undefined ? undefined : tail - head.length + parsed.tail,
  };
}
