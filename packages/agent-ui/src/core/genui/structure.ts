import type { PropKind } from "./catalog.js";
import { fail } from "./errors.js";
import { invalid, isObject, own } from "./evaluate.js";
import { type Component, MAX_DEPTH, MAX_NODES } from "./nodes.js";
import type { ValidationConfig } from "./processor.js";

// The checks over a surface's component graph (A2UI v1.0 "UI composition", "Composition validation rules"). They
// load on first use: only a `ValidationConfig` or a catalog with `allowedParents` or `allowedChildren` needs them.

const quoted = (names: readonly string[]) => `[${names.map((name) => `'${name}'`).join(", ")}]`;

type Reference = {
  id: string;
  /** Where it sits, as messages name it: `children[1]`, `tabs[0].child`. */
  field: string;
  /** Where it sits in the component, as a JSON Pointer. */
  pointer: string;
};

/** The component ids a property refers to: its `ComponentId` and `ChildList` values, nested ones included. */
function* references(
  value: unknown,
  kind: PropKind | undefined,
  at: (string | number)[],
): Generator<Reference> {
  const here = (id: string, path: (string | number)[]): Reference => ({
    id,
    field: path
      .map((part, i) => (typeof part === "number" ? `[${part}]` : i > 0 ? `.${part}` : part))
      .join(""),
    pointer: `/${path.join("/")}`,
  });
  if (kind === "child") {
    if (typeof value === "string") yield here(value, at);
  } else if (kind === "children") {
    if (Array.isArray(value)) {
      for (const [i, id] of value.entries()) if (typeof id === "string") yield here(id, [...at, i]);
    } else if (isObject(value) && typeof value.componentId === "string") yield here(value.componentId, at);
  } else if (typeof kind === "object") {
    const list = "items" in kind;
    const props = list ? kind.items : kind.props;
    const items = list ? (Array.isArray(value) ? value : []) : [value];
    for (const [i, item] of items.entries())
      if (isObject(item))
        for (const [key, each] of Object.entries(props))
          yield* references(item[key], each, list ? [...at, i, key] : [...at, key]);
  }
}

const referencesOf = (component: Component) =>
  Object.entries(component.props).flatMap(([key, value]) => [
    ...references(value, own(own(component.catalog.components, component.type)?.props, key), [key]),
  ]);

// `allowedParents` and `allowedChildren` (A2UI v1.0 "Composition validation rules"), with `Surface` the root's
// parent, over the edges the batch adds or changes.
export function composition(graph: Map<string, Component>, where: Map<string, string>) {
  const allows = (list: string[] | undefined, type: string) => list === undefined || list.includes(type);
  const check = (
    parent: Pick<Component, "id" | "type"> & { allowed?: string[] },
    child: Component,
    field?: string,
  ) => {
    const childSpec = own(child.catalog.components, child.type);
    if (!allows(childSpec?.parents, parent.type))
      throw invalid(
        `Component '${child.id}' (${child.type}) cannot be placed under parent '${parent.id}' (${parent.type}). Allowed parents: ${quoted(childSpec?.parents ?? [])}.`,
        where.get(child.id) ?? (field && `${where.get(parent.id)}${field}`),
        "UNALLOWED_PARENT",
      );
    if (!allows(parent.allowed, child.type))
      throw invalid(
        `Container '${parent.id}' (${parent.type}) cannot contain child '${child.id}' (${child.type}). Allowed children: ${quoted(parent.allowed ?? [])}.`,
        where.has(parent.id) ? `${where.get(parent.id)}${field}` : where.get(child.id),
        "UNALLOWED_CHILD",
      );
  };
  const root = graph.get("root");
  if (root && where.has("root")) check({ id: "Surface", type: "Surface" }, root);
  for (const parent of graph.values()) {
    const allowed = own(parent.catalog.components, parent.type)?.children;
    for (const { id, pointer } of referencesOf(parent)) {
      const child = graph.get(id);
      if (child && (where.has(parent.id) || where.has(id)))
        check({ id: parent.id, type: parent.type, ...(allowed && { allowed }) }, child, pointer);
    }
  }
}

// Root presence, dangling references, cycles, depth and size, then reachability (A2UI v1.0 "UI composition").
export function topology(graph: Map<string, Component>, config: ValidationConfig) {
  const edges = new Map([...graph.values()].map((component) => [component.id, referencesOf(component)]));
  if (!config.allowDanglingReferences)
    for (const [id, refs] of edges)
      for (const { id: child, field } of refs)
        if (!graph.has(child))
          throw fail(
            "IntegrityError",
            `Dangling reference: component '${id}' references non-existent component '${child}' in field '${field}'`,
          );
  const state = new Map<string, "open" | "done">();
  const visit = (id: string) => {
    state.set(id, "open");
    for (const { id: child } of edges.get(id) ?? []) {
      if (child === id)
        throw fail("RecursionError", `Self-reference detected: component '${id}' references itself`);
      if (state.get(child) === "open")
        throw fail(
          "RecursionError",
          `Circular reference detected: circular component reference from '${id}' to '${child}'`,
        );
      if (!state.has(child) && graph.has(child)) visit(child);
    }
    state.set(id, "done");
  };
  for (const id of [...graph.keys()].sort()) if (!state.has(id)) visit(id);
  if (!graph.has("root")) {
    if (!config.allowMissingRoot)
      throw fail("IntegrityError", "Missing root component: no component has id 'root'");
    return;
  }
  // Depth below the root and the size the tree expands to, per component, memoized over the acyclic graph.
  const limit = config.maxDepth ?? MAX_DEPTH;
  const sizes = new Map<string, [depth: number, nodes: number]>();
  const measure = (id: string): [number, number] => {
    const known = sizes.get(id);
    if (known) return known;
    let depth = 0;
    let nodes = 1;
    for (const { id: child } of edges.get(id) ?? [])
      if (graph.has(child)) {
        const [below, count] = measure(child);
        depth = Math.max(depth, below + 1);
        nodes = Math.min(nodes + count, MAX_NODES + 1);
      }
    const size: [number, number] = [depth, nodes];
    sizes.set(id, size);
    return size;
  };
  const [depth, nodes] = measure("root");
  if (depth > limit)
    throw fail("RecursionError", `Global recursion limit exceeded: depth ${depth} exceeds ${limit}`);
  if (nodes > MAX_NODES)
    throw fail(
      "RecursionError",
      `Expanded component tree limit exceeded: the tree expands past ${MAX_NODES} nodes`,
    );
  if (config.allowOrphanComponents) return;
  const reached = new Set<string>();
  const reach = (id: string) => {
    if (reached.has(id)) return;
    reached.add(id);
    for (const { id: child } of edges.get(id) ?? []) reach(child);
  };
  reach("root");
  const orphan = [...graph.keys()].sort().find((id) => !reached.has(id));
  if (orphan) throw fail("IntegrityError", `Component '${orphan}' is not reachable from 'root'`);
}
