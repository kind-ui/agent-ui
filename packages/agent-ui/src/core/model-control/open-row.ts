export function focusOpenRow(
  root: HTMLElement,
  openRow: () => string | null,
  subscribe: (listener: () => void) => () => void,
): () => void {
  let previous: string | null | undefined;
  let frame: number | undefined;
  const focus = () => {
    frame = undefined;
    const row = openRow();
    if (row === null || previous === row) return;
    const contentId = root
      .querySelector('[data-menu-part="trigger"] [aria-controls]')
      ?.getAttribute("aria-controls");
    const tree = root.getRootNode();
    const content = contentId
      ? ((tree instanceof ShadowRoot ? tree.getElementById(contentId) : null) ??
        root.ownerDocument.getElementById(contentId))
      : null;
    const submenu = [
      ...(content ?? root).querySelectorAll<HTMLElement>("[data-model-control-row][data-open]"),
    ].find((el) => el.getAttribute("data-model-control-row") === row && !el.closest("[hidden], [inert]"));
    if (!submenu) return;
    const items = [
      ...submenu.querySelectorAll<HTMLElement>(
        '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]',
      ),
    ].filter(
      (el) => el.closest('[role="menu"]') === submenu && !el.matches('[aria-disabled="true"], [disabled]'),
    );
    previous = row;
    (
      items.find((item) => item.matches('[role="menuitemradio"][aria-checked="true"]')) ??
      items[0] ??
      submenu
    ).focus();
  };
  const read = () => {
    const row = openRow();
    if (row === null) previous = null;
    else if (previous !== row && frame === undefined) frame = requestAnimationFrame(focus);
  };
  const observer = new MutationObserver(read);
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-open", "aria-checked"],
  });
  const unsubscribe = subscribe(read);
  read();
  return () => {
    observer.disconnect();
    unsubscribe();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}
