import { GenuiError } from "./errors.js";
import type { UrlCheck, UrlContext } from "./url-policy.js";

// Which component properties hold URLs, from each catalog's `x-a2ui-url-context` marks, as A2UI's URL security
// policy reads them: on properties, `items`, `additionalProperties`, `allOf`/`oneOf`/`anyOf` branches and local
// `#/$defs/` targets. A mark anywhere else, or on a schema that never holds a string, fails the catalog.

type Mark = UrlContext | "none";
type Schema = Readonly<Record<string, unknown>>;

/** Where a component's URLs are: a context for a string (or each string in a list), and the plans inside. */
export type UrlPlan = {
  context?: Mark;
  props?: Record<string, UrlPlan>;
  items?: UrlPlan;
  additional?: UrlPlan;
};

const KEYWORD = "x-a2ui-url-context";
const STRENGTH: Record<Mark, number> = { none: 0, media: 1, navigation: 2, embed: 3 };
// Keywords whose schemas the policy never reads, so a mark inside them would go unchecked.
const UNSUPPORTED = [
  "patternProperties",
  "unevaluatedProperties",
  "unevaluatedItems",
  "prefixItems",
  "if",
  "then",
  "else",
  "not",
  "contains",
  "dependentSchemas",
  "propertyNames",
];

const isSchema = (value: unknown): value is Schema =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const fail = (message: string) => new GenuiError("CatalogError", `A2UI catalog: ${message}`, "CATALOG_ERROR");

const stronger = (a: Mark | undefined, b: Mark | undefined) =>
  a === undefined ? b : b === undefined || STRENGTH[a] >= STRENGTH[b] ? a : b;

const marked = (plan: UrlPlan | undefined) => plan?.context !== undefined && plan.context !== "none";

function merge(a: UrlPlan | undefined, b: UrlPlan | undefined): UrlPlan | undefined {
  if (!a || !b) return a ?? b;
  const props = { ...a.props };
  for (const [key, plan] of Object.entries(b.props ?? {})) props[key] = merge(props[key], plan) as UrlPlan;
  const context = stronger(a.context, b.context);
  const items = merge(a.items, b.items);
  const additional = merge(a.additional, b.additional);
  return {
    ...(context && { context }),
    ...(Object.keys(props).length > 0 && { props }),
    ...(items && { items }),
    ...(additional && { additional }),
  };
}

const typesOf = (schema: Schema): readonly unknown[] | undefined =>
  schema.type === undefined ? undefined : Array.isArray(schema.type) ? schema.type : [schema.type];

/** Builds the URL plans of one catalog document, and throws when a mark isn't one the policy can enforce. */
function reader(document: Schema) {
  const defs = isSchema(document.$defs) ? document.$defs : {};
  const byDef = new Map<string, UrlPlan>();
  const building = new Set<string>();

  const target = (ref: unknown): { name: string; schema: Schema } | undefined => {
    if (typeof ref !== "string" || !ref.startsWith("#/$defs/")) return undefined;
    const name = ref.slice("#/$defs/".length);
    const schema = defs[name];
    return isSchema(schema) ? { name, schema } : undefined;
  };

  const markOf = (schema: Schema, inside: boolean): Mark | undefined => {
    if (!(KEYWORD in schema)) return undefined;
    const mark = schema[KEYWORD];
    if (mark !== "media" && mark !== "navigation" && mark !== "embed" && mark !== "none")
      throw fail(`${KEYWORD} is media, navigation, embed or none, not ${JSON.stringify(mark)}`);
    if (mark === "none") return mark;
    if (inside) throw fail(`${KEYWORD} can't sit where the URL policy doesn't read it`);
    // The declared type, after a local `$ref`: a URL mark needs a string, or a list of strings.
    const types = typesOf(schema) ?? (target(schema.$ref) && typesOf(target(schema.$ref)?.schema as Schema));
    if (types && !types.includes("string") && !types.includes("array"))
      throw fail(`${KEYWORD} marks a schema that never holds a string`);
    const items = isSchema(schema.items) ? typesOf(schema.items) : undefined;
    if (types && !types.includes("string") && items && !items.includes("string"))
      throw fail(`${KEYWORD} marks a list whose items aren't strings`);
    return mark;
  };

  // `inside` is true under a keyword the policy doesn't read, or in a function's arguments: any URL mark there
  // fails, and nothing is planned.
  const plan = (schema: unknown, inside: boolean, seen: ReadonlySet<string>): UrlPlan | undefined => {
    if (!isSchema(schema)) return undefined;
    const context = markOf(schema, inside);
    let result: UrlPlan | undefined = context ? { context } : undefined;
    const ref = schema.$ref;
    const local = target(ref);
    if (local) {
      if (inside) {
        if (!seen.has(local.name)) plan(local.schema, true, new Set(seen).add(local.name));
      } else result = merge(result, def(local.name, local.schema));
    } else if (typeof ref === "string" && ref.startsWith("#/") && context && context !== "none") {
      throw fail(`${KEYWORD} can't sit beside ${ref}, outside #/$defs/`);
    }
    for (const branch of ["allOf", "oneOf", "anyOf"] as const) {
      const branches = schema[branch];
      if (Array.isArray(branches))
        for (const each of branches) result = merge(result, plan(each, inside, seen));
    }
    if (isSchema(schema.properties)) {
      const props: Record<string, UrlPlan> = {};
      for (const [key, each] of Object.entries(schema.properties)) {
        const planned = plan(each, inside, seen);
        if (planned) props[key] = planned;
      }
      if (Object.keys(props).length > 0) result = merge(result, { props });
    }
    const items = plan(schema.items, inside, seen);
    if (items) result = merge(result, { items });
    const additional = plan(schema.additionalProperties, inside, seen);
    if (additional) result = merge(result, { additional });
    for (const keyword of UNSUPPORTED) {
      const value = schema[keyword];
      const nested = Array.isArray(value) ? value : isSchema(value) ? [value] : [];
      // `patternProperties` and `dependentSchemas` hold schemas by name.
      const schemas =
        keyword === "patternProperties" || keyword === "dependentSchemas"
          ? nested.flatMap((each) => (isSchema(each) ? Object.values(each) : []))
          : nested;
      for (const each of schemas) plan(each, true, seen);
    }
    return result;
  };

  // A `$defs` entry's plan, built once and shared, so a recursive definition plans as a cycle.
  const def = (name: string, schema: Schema): UrlPlan | undefined => {
    const known = byDef.get(name);
    if (known) return known;
    if (building.has(name)) {
      const shell: UrlPlan = {};
      byDef.set(name, shell);
      return shell;
    }
    building.add(name);
    const built = plan(schema, false, new Set());
    building.delete(name);
    const shell = byDef.get(name);
    if (shell) {
      Object.assign(shell, built);
      return shell;
    }
    if (built) byDef.set(name, built);
    return built;
  };

  return { plan, def, defs };
}

/** Each component's URL plan, by component name. Throws when the catalog marks a URL the policy can't enforce. */
export function urlPlans(document: Schema): Map<string, UrlPlan> {
  const { plan, def, defs } = reader(document);
  for (const [name, schema] of Object.entries(defs)) if (isSchema(schema)) def(name, schema);
  const functions = isSchema(document.functions) ? document.functions : {};
  for (const fn of Object.values(functions)) plan(fn, true, new Set());
  const plans = new Map<string, UrlPlan>();
  const components = isSchema(document.components) ? document.components : {};
  for (const [name, schema] of Object.entries(components)) {
    const planned = plan(schema, false, new Set());
    if (planned?.props) plans.set(name, planned);
  }
  return plans;
}

/**
 * A resolved value with each URL its plan marks checked: a blocked URL becomes `null`, and a blocked string in a
 * list is left out. Values the plan doesn't reach, and non-strings where a URL is marked, are kept.
 */
export function applyUrlPlan(
  value: unknown,
  plan: UrlPlan,
  check: UrlCheck,
  blocked: (url: string, context: UrlContext) => void,
): unknown {
  const checked = (url: string, context: UrlContext) => {
    const allowed = check(url, context);
    if (allowed === undefined) blocked(url, context);
    return allowed;
  };
  if (typeof value === "string") {
    return marked(plan) ? (checked(value, plan.context as UrlContext) ?? null) : value;
  }
  if (Array.isArray(value)) {
    const context = stronger(plan.context, plan.items?.context);
    const out: unknown[] = [];
    for (const item of value) {
      if (typeof item === "string") {
        if (context === undefined || context === "none") out.push(item);
        else {
          const allowed = checked(item, context);
          if (allowed !== undefined) out.push(allowed);
        }
      } else if (plan.items && (!Array.isArray(item) || marked(plan.items))) {
        out.push(applyUrlPlan(item, plan.items, check, blocked));
      } else out.push(item);
    }
    return out;
  }
  if (isSchema(value) && (plan.props || plan.additional)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      const inner =
        (plan.props && Object.hasOwn(plan.props, key) ? plan.props[key] : undefined) ?? plan.additional;
      // A data property, so a key named `__proto__` stays a key.
      Object.defineProperty(out, key, {
        value: inner ? applyUrlPlan(item, inner, check, blocked) : item,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  }
  return value;
}
