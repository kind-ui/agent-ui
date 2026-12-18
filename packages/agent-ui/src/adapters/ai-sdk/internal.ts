// What the render layers share, since they may import the package only through its entries. Not public API: it
// changes in any release.
export { type ChatChangeDecisions, decide, withDecisions } from "./changes.js";
export {
  type ComposerSends,
  chatMarkdown,
  chatViewFor,
  composerSends,
  editNote,
  isRunning,
  liveActions,
  messageText,
} from "./chat.js";
export {
  artifactsOf,
  type QuestionDisplay,
  rendererFor,
  type ToolDisplay,
  type ToolRendererSets,
  toolDisplay,
  toolRendererProps,
} from "./renderers.js";
export { EMPTY_TITLE, followUpsOf, starterItems, starterPrompt } from "./starters.js";
export { chatGroup, streams, workParts } from "./summary.js";
