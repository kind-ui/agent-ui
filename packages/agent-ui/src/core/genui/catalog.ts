import { type UrlPlan, urlPlans } from "./url-marks.js";

// What the processor needs from a catalog document (A2UI v1.0 "The component catalog"): each component's dynamic,
// child, action and check properties, its composition constraints and URL marks, and each function's arguments.
// Specs are plain data, so a catalog can ship compiled and the document stays out of the bundle.

/** How a property resolves: a `Dynamic*` type, a child reference, an action, or a structure holding those. */
export type PropKind =
  | "string"
  | "number"
  | "boolean"
  | "list"
  | "value"
  | "child"
  | "children"
  | "action"
  | { items: Record<string, PropKind> }
  | { props: Record<string, PropKind> };

export type ComponentSpec = {
  /** Properties that resolve; any other property is a literal. */
  props: Record<string, PropKind>;
  /** Carries `@checks` (`Checkable`). */
  checks?: true;
  /** `allowedParents`: the parent types it may sit under, `Surface` for the root. */
  parents?: string[];
  /** `allowedChildren`: the child types it may hold. */
  children?: string[];
  /** Where its URLs are, from `x-a2ui-url-context`. */
  urls?: UrlPlan;
  /** Envelope names it declares as properties of its own: `catalogId`, `metadata`, `accessibility`, `checks`. */
  own?: string[];
};

export type FunctionSpec = {
  args: Record<string, PropKind>;
  /** The JSON type a literal argument must have, where its schema names one. */
  types?: Record<string, string>;
  /** Argument names it requires. */
  required?: string[];
  /** Takes no argument it doesn't declare. */
  closed?: true;
  /** `requiresUserActivation`. */
  activation?: true;
  /** `allowedCallers`, when not `rendererOnly`. */
  callers?: "agentOnly" | "rendererOrAgent";
};

export type CatalogSpec = {
  id: string;
  version: string;
  components: Record<string, ComponentSpec>;
  functions: Record<string, FunctionSpec>;
};

type Schema = Readonly<Record<string, unknown>>;

const isSchema = (value: unknown): value is Schema =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const COMMON: Record<string, PropKind> = {
  DynamicString: "string",
  DynamicNumber: "number",
  DynamicBoolean: "boolean",
  DynamicStringList: "list",
  DynamicValue: "value",
  DataBinding: "value",
  FunctionCall: "value",
  ComponentId: "child",
  Child: "child",
  ChildList: "children",
  Action: "action",
};

// The literal a `Dynamic*` argument takes when it's neither a binding nor a call. A `DynamicBoolean` takes any
// value and coerces it.
const LITERAL: Record<string, string> = { string: "string", number: "number", list: "array" };

// The `Dynamic*` type an inline union of one literal type, a binding and a call is.
const INLINE: Record<string, PropKind> = { string: "string", number: "number", boolean: "boolean" };

const ENVELOPE_NAMES = ["catalogId", "metadata", "accessibility", "checks"];

const COMMON_REF = /^common_types\.json#\/\$defs\/(\w+)$/;

/** Compiles a catalog document. Throws a `CatalogError` when it marks a URL the policy can't enforce. */
export function compileCatalog(document: Schema): CatalogSpec {
  const defs = isSchema(document.$defs) ? document.$defs : {};

  const kindOf = (schema: unknown, seen: ReadonlySet<string> = new Set()): PropKind | undefined => {
    if (!isSchema(schema)) return undefined;
    const ref = typeof schema.$ref === "string" ? schema.$ref : "";
    const common = COMMON_REF.exec(ref)?.[1];
    if (common && common in COMMON) return COMMON[common];
    const local = ref.startsWith("#/$defs/") ? ref.slice(8) : undefined;
    // A local name the document doesn't define but the common types do reads as the common type.
    if (local && !(local in defs) && local in COMMON) return COMMON[local];
    // A definition that refers to itself resolves its deeper levels as plain values.
    if (local) return seen.has(local) ? "value" : kindOf(defs[local], new Set(seen).add(local));
    const options = [schema.oneOf, schema.anyOf].filter(Array.isArray).flat();
    const union = options.map((each) => kindOf(each, seen)).filter((kind) => kind !== undefined);
    // A union that takes a binding or a call resolves, as the `Dynamic*` type its literal option names when there's
    // one, such as an inline `DynamicBoolean`; otherwise it may hold a structure that does.
    const dynamic = union.find((kind) => typeof kind === "string");
    if (dynamic !== undefined) {
      if (union.every((kind) => kind === dynamic) && dynamic !== "value") return dynamic;
      const literals = options
        .filter((each) => isSchema(each) && typeof each.type === "string")
        .map((each) => (each as Schema).type);
      const typed = literals.length === 1 ? INLINE[literals[0] as string] : undefined;
      return typed ?? "value";
    }
    if (union[0]) return union[0];
    for (const each of Array.isArray(schema.allOf) ? schema.allOf : []) {
      const kind = kindOf(each, seen);
      if (kind) return kind;
    }
    if (isSchema(schema.items)) {
      // A list of `ComponentId`s is a child list.
      if (kindOf(schema.items, seen) === "child") return "children";
      const items = propsOf(schema.items, seen);
      if (items) return { items };
    }
    const props = propsOf(schema, seen);
    if (props) return { props };
    // A map whose values resolve.
    return isSchema(schema.additionalProperties) && kindOf(schema.additionalProperties, seen)
      ? "value"
      : undefined;
  };

  const propsOf = (schema: Schema, seen?: ReadonlySet<string>): Record<string, PropKind> | undefined => {
    const props: Record<string, PropKind> = {};
    const parts = [schema, ...(Array.isArray(schema.allOf) ? schema.allOf : [])].filter(isSchema);
    for (const part of parts) {
      for (const [name, each] of Object.entries(isSchema(part.properties) ? part.properties : {})) {
        const kind = kindOf(each, seen);
        if (kind) props[name] = kind;
      }
    }
    return Object.keys(props).length > 0 ? props : undefined;
  };

  const urls = urlPlans(document);
  const components: Record<string, ComponentSpec> = {};
  for (const [name, schema] of Object.entries(isSchema(document.components) ? document.components : {})) {
    if (!isSchema(schema)) continue;
    const parts = [schema, ...(Array.isArray(schema.allOf) ? schema.allOf : [])].filter(isSchema);
    const spec: ComponentSpec = { props: propsOf(schema) ?? {} };
    delete spec.props["@checks"];
    if (
      parts.some(
        (part) =>
          part.$ref === "common_types.json#/$defs/Checkable" ||
          (isSchema(part.properties) && "@checks" in part.properties),
      )
    )
      spec.checks = true;
    if (Array.isArray(schema.allowedParents)) spec.parents = schema.allowedParents.map(String);
    if (Array.isArray(schema.allowedChildren)) spec.children = schema.allowedChildren.map(String);
    const plan = urls.get(name);
    if (plan) spec.urls = plan;
    const own = ENVELOPE_NAMES.filter((key) =>
      parts.some((part) => isSchema(part.properties) && key in part.properties),
    );
    if (own.length > 0) spec.own = own;
    components[name] = spec;
  }
  const functions: Record<string, FunctionSpec> = {};
  for (const [name, schema] of Object.entries(isSchema(document.functions) ? document.functions : {})) {
    if (!isSchema(schema)) continue;
    const args =
      isSchema(schema.properties) && isSchema(schema.properties.args) ? schema.properties.args : {};
    const spec: FunctionSpec = { args: propsOf(args) ?? {} };
    const declared = isSchema(args.properties) ? args.properties : {};
    const types: Record<string, string> = {};
    for (const [arg, schema] of Object.entries(declared)) {
      spec.args[arg] ??= "value";
      const kind = spec.args[arg];
      const type =
        typeof kind === "string" && kind in LITERAL
          ? LITERAL[kind]
          : isSchema(schema) && typeof schema.type === "string"
            ? schema.type
            : undefined;
      if (type) types[arg] = type;
    }
    if (Object.keys(types).length > 0) spec.types = types;
    if (Array.isArray(args.required) && args.required.length > 0) spec.required = args.required.map(String);
    if (args.additionalProperties === false || args.unevaluatedProperties === false) spec.closed = true;
    if (schema.requiresUserActivation === true) spec.activation = true;
    if (schema.allowedCallers === "agentOnly" || schema.allowedCallers === "rendererOrAgent")
      spec.callers = schema.allowedCallers;
    functions[name] = spec;
  }
  return {
    id: String(document.catalogId ?? document.$id ?? ""),
    version: String(document.protocolVersion ?? "0.9"),
    components,
    functions,
  };
}
