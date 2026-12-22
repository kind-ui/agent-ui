// Generative UI: A2UI v1.0 surfaces rendered with Agent UI blocks. Opt-in; nothing in `./core` imports it.
export { basicCatalog } from "./basic-catalog.js";
export type { CatalogSpec, ComponentSpec, FunctionSpec, PropKind } from "./catalog.js";
export { type ErrorCategory, GenuiError } from "./errors.js";
export {
  basicFunctions,
  type FunctionScope,
  type GenuiFunction,
  type ValidationResult,
} from "./functions.js";
export { type ActionEvent, Binding, type Component, Node, type NodeAction, type NodeState } from "./nodes.js";
export {
  type ActionMessage,
  Processor,
  type ProcessorOptions,
  preloadChecks,
  type RendererError,
  Surface,
  type ValidationConfig,
  VERSION,
} from "./processor.js";
export { createUrlCheck, redactUrl, type UrlCheck, type UrlContext, type UrlPolicy } from "./url-policy.js";
