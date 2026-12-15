import { MODEL_MARKS, type SvgIcon } from "@kind-ui/agent-ui/core";

// The model marks Agent UI ships, from svg-logos (CC0). Gemini's names its gradients, filters and masks, so it goes in
// as an image, whose ids stay its own.

function Mark({ icon }: { icon: SvgIcon }) {
  return (
    <svg
      viewBox={`0 0 ${icon.width} ${icon.height}`}
      fill="currentColor"
      aria-hidden="true"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the markup is Agent UI's own marks.
      dangerouslySetInnerHTML={{ __html: icon.body }}
    />
  );
}

const gemini = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MODEL_MARKS.gemini.width} ${MODEL_MARKS.gemini.height}">${MODEL_MARKS.gemini.body}</svg>`,
)}`;

export const ClaudeLogo = () => <Mark icon={MODEL_MARKS.claude} />;
export const GPTLogo = () => <Mark icon={MODEL_MARKS.gpt} />;
export const GeminiLogo = () => <img src={gemini} alt="" />;
export const GrokLogo = () => <Mark icon={MODEL_MARKS.grok} />;
export const MAILogo = () => <Mark icon={MODEL_MARKS.mai} />;
