import { definePrimitive } from "../define-primitive.js";
import { type IndicatorPrimitive, indicator } from "../indicator.js";

export const typingIndicatorPrimitive: IndicatorPrimitive = definePrimitive({
  name: "kind-typing-indicator",
  // A CSS loop the compositor runs, which a host can turn off with `--kind-dot-flow: none`.
  ...indicator("Typing", { css: true }),
});
