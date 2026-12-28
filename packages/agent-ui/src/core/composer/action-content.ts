export function bindActionContent(button: HTMLElement, recover: () => void) {
  const update = () => {
    button.toggleAttribute("data-custom-content", !!button.firstElementChild || !!button.textContent?.trim());
  };
  const observer = new MutationObserver(update);
  observer.observe(button, { childList: true, characterData: true, subtree: true });
  update();
  return () => {
    observer.disconnect();
    recover();
  };
}
