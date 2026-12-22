// Generative UI: A2UI v1.0 surfaces rendered with Agent UI blocks. Opt-in; nothing in `./core` imports it.
export { basicCatalog } from "./basic-catalog.js";
export type {
  AudioPlayerBlock,
  ButtonBlock,
  CardBlock,
  CheckBoxBlock,
  ChoiceOption,
  ChoicePickerBlock,
  DateTimeInputBlock,
  DividerBlock,
  IconBlock,
  ImageBlock,
  ListBlock,
  ModalBlock,
  RowBlock,
  SliderBlock,
  TabsBlock,
  TextBlock,
  TextFieldBlock,
  VideoBlock,
} from "./blocks.js";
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
export {
  type SurfaceAction,
  type SurfaceApi,
  type SurfaceButtonState,
  type SurfaceCheckBoxState,
  type SurfaceChoicePickerState,
  type SurfaceData,
  type SurfaceDateTimeState,
  type SurfaceField,
  type SurfaceModalState,
  type SurfaceOptions,
  type SurfacePrimitive,
  type SurfaceSliderState,
  type SurfaceState,
  type SurfaceTabsState,
  type SurfaceTextFieldState,
  type SurfaceTextState,
  surfacePrimitive,
} from "./surface.js";
export type { BlockReader, NodeAccessibility, NodeRef, NodeView } from "./tree.js";
export { createUrlCheck, redactUrl, type UrlCheck, type UrlContext, type UrlPolicy } from "./url-policy.js";
