import { MODEL_MARKS } from "@kind-ui/agent-ui/core";

const markup = ({ body, width, height }: { body: string; width: number; height: number }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="currentColor" aria-hidden="true">${body}</svg>`;

/** Core's model marks as `svg` markup. */
export const logos = {
  claude: markup(MODEL_MARKS.claude),
  openai: markup(MODEL_MARKS.gpt),
  microsoft: markup(MODEL_MARKS.mai),
  gemini: markup(MODEL_MARKS.gemini),
  grok: markup(MODEL_MARKS.grok),
};
