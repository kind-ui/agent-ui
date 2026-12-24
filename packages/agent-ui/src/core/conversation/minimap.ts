export function focusConversationViewport(viewport: HTMLElement | undefined): void {
  viewport?.focus({ preventScroll: true });
}
