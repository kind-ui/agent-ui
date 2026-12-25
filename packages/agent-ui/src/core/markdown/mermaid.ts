import type { Diagram, DiagramTheme } from "../code-block/code-block.js";
import type { MarkdownExtension } from "./engine.js";

type Rgb = [number, number, number];

let library: Promise<typeof import("mermaid")> | undefined;
// Mermaid configures one shared instance, so each drawing configures it and runs alone.
let queue: Promise<unknown> = Promise.resolve();
let count = 0;
let canvas: CanvasRenderingContext2D | null | undefined;

// Mermaid mixes its colors itself and reads only hex, rgb and hsl, so each is painted over the colors behind it and
// read back: any CSS color, translucent ones included, comes out opaque sRGB.
function toRgb(...layers: string[]): Rgb {
  canvas ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", {
    willReadFrequently: true,
  });
  if (!canvas) return [0, 0, 0];
  for (const fill of ["#fff", ...layers]) {
    canvas.fillStyle = fill;
    canvas.fillRect(0, 0, 1, 1);
  }
  const [r = 0, g = 0, b = 0] = canvas.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

const css = (color: Rgb) => `rgb(${color.map(Math.round).join(" ")})`;
const mix = (from: Rgb, to: Rgb, amount: number) =>
  css(from.map((value, index) => value + ((to[index] ?? 0) - value) * amount) as Rgb);

function variables(theme: DiagramTheme) {
  const behind = [...theme.backgrounds].reverse();
  const background = toRgb(...behind);
  const [text, muted, border, accent] = [theme.text, theme.muted, theme.border, theme.accent].map((color) =>
    toRgb(...behind, color),
  ) as [Rgb, Rgb, Rgb, Rgb];
  return {
    darkMode: (background[0] * 299 + background[1] * 587 + background[2] * 114) / 1000 < 128,
    fontFamily: theme.font,
    background: css(background),
    primaryColor: mix(background, accent, 0.12),
    primaryBorderColor: mix(background, accent, 0.55),
    primaryTextColor: css(text),
    secondaryColor: mix(background, text, 0.06),
    tertiaryColor: mix(background, text, 0.03),
    lineColor: css(muted),
    textColor: css(text),
    clusterBorder: css(border),
    edgeLabelBackground: css(background),
  };
}

const draw: Diagram = (code, theme) => {
  const drawing = queue.then(async () => {
    // A failed load isn't kept, so drawing again, as Retry does, loads it again.
    library ??= import("mermaid").catch((error: unknown) => {
      library = undefined;
      throw error;
    });
    const { default: mermaid } = await library;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      theme: "base",
      themeVariables: variables(theme),
    });
    count += 1;
    const { svg } = await mermaid.render(`kind-mermaid-${count}`, code);
    return svg;
  });
  queue = drawing.catch(() => undefined);
  return drawing;
};

/** ```` ```mermaid ```` fences drawn as diagrams with Mermaid, which loads when the first one closes. */
export function mermaid(): MarkdownExtension {
  return { diagrams: { mermaid: draw } };
}
