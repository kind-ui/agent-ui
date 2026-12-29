// Kept per root, so StrictMode's second bind doesn't warn again but a child moved to another Composer does.
const warnedByRoot = new WeakMap<HTMLElement, WeakSet<Element>>();

/** The boxes in the controls row; contents wrappers don't occupy space of their own. */
export function composerControlBoxes(parent: Element): HTMLElement[] {
  const boxes: HTMLElement[] = [];
  for (const child of parent.children) {
    if (!(child instanceof HTMLElement) || child.hasAttribute("data-composer-more-popover")) continue;
    const { display } = getComputedStyle(child);
    if (display === "contents") boxes.push(...composerControlBoxes(child));
    else if (display !== "none") boxes.push(child);
  }
  return boxes;
}

export function warnUnplacedChildren(root: HTMLElement): (() => void) | undefined {
  try {
    if (process.env.NODE_ENV !== "development") return;
  } catch {
    return;
  }

  const warned = warnedByRoot.get(root) ?? new WeakSet<Element>();
  warnedByRoot.set(root, warned);
  const check = () => {
    frame = 0;
    const grid = root.querySelector('[data-slot="file-input-dropzone"]');
    if (!grid) return;
    const style = getComputedStyle(grid);
    if (style.display !== "grid" || style.gridTemplateAreas === "none") return;
    const areas = new Set(style.gridTemplateAreas.match(/[\w-]+/g));
    const visit = (parent: Element) => {
      for (const child of parent.children) {
        const { display, position, gridArea } = getComputedStyle(child);
        if (display === "none" || position === "absolute" || position === "fixed") continue;
        if (display === "contents") {
          visit(child);
          continue;
        }
        const area = gridArea.split(/[ /]/, 1)[0] ?? "";
        if (areas.has(area) || areas.has(area.replace(/-(start|end)$/, "")) || warned.has(child)) continue;
        warned.add(child);
        console.warn(`Composer: place <${child.localName}> in a named grid area or inside ComposerControls.`);
      }
    };
    visit(grid);
  };
  let frame = requestAnimationFrame(check);
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(check);
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style"],
  });
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}
