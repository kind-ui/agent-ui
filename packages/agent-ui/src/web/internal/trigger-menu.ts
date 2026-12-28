import "@ui-sdk/web/trigger-menu";

const classes = [
  "contents",
  "[&_[data-slot=trigger-menu-input]]:min-h-16",
  "[&_[data-slot=trigger-menu-input]]:w-full",
  "[&_[data-slot=trigger-menu-input]]:rounded-[var(--kind-radius-md)]",
  "[&_[data-slot=trigger-menu-input]]:border",
  "[&_[data-slot=trigger-menu-input]]:border-[var(--kind-color-border)]",
  "[&_[data-slot=trigger-menu-input]]:bg-[var(--kind-color-surface)]",
  "[&_[data-slot=trigger-menu-input]]:px-3",
  "[&_[data-slot=trigger-menu-input]]:py-2",
  "[&_[data-slot=trigger-menu-input]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=trigger-menu-input]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=trigger-menu-input]]:outline-hidden",
  "[&_[data-slot=trigger-menu-input]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=trigger-menu-content]]:z-50",
  "[&_[data-slot=trigger-menu-content]]:min-w-[var(--kind-trigger-menu-min-width,10rem)]",
  "[&_[data-slot=trigger-menu-content]]:rounded-[var(--kind-popup-radius)]",
  "[&_[data-slot=trigger-menu-content]]:bg-[var(--kind-color-raised)]",
  "[&_[data-slot=trigger-menu-content]]:p-[var(--kind-popup-padding)]",
  "[&_[data-slot=trigger-menu-content]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=trigger-menu-content]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=trigger-menu-content]]:shadow-[var(--kind-shadow-popover)]",
  "[&_[data-slot=trigger-menu-content]]:outline-hidden",
  "[&_[data-slot=trigger-menu-list]]:flex",
  "[&_[data-slot=trigger-menu-list]]:flex-col",
  "[&_[data-slot=trigger-menu-item]]:flex",
  "[&_[data-slot=trigger-menu-item]]:cursor-default",
  "[&_[data-slot=trigger-menu-item]]:select-none",
  "[&_[data-slot=trigger-menu-item]]:items-center",
  "[&_[data-slot=trigger-menu-item]]:gap-2",
  "[&_[data-slot=trigger-menu-item]]:rounded-[var(--kind-radius-md)]",
  "[&_[data-slot=trigger-menu-item]]:px-2.5",
  "[&_[data-slot=trigger-menu-item]]:min-h-[var(--kind-menu-row-height)]",
  "[&_[data-slot=trigger-menu-item]]:py-[calc((var(--kind-menu-row-height)_-_1.25rem)/2)]",
  "[&_[data-slot=trigger-menu-item]]:outline-hidden",
  "[&_[data-slot=trigger-menu-item]]:focus-visible:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=trigger-menu-item]]:data-highlighted:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=trigger-menu-item]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=trigger-menu-empty]]:px-2",
  "[&_[data-slot=trigger-menu-empty]]:py-1.5",
  "[&_[data-slot=trigger-menu-empty]]:text-[var(--kind-color-muted)]",
];

export function defineInternalTriggerMenu(): void {
  if (customElements.get("kind-internal-trigger-menu")) return;
  customElements.define(
    "kind-internal-trigger-menu",
    class extends HTMLElement {
      connectedCallback(): void {
        this.classList.add(...classes);
      }
    },
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-internal-trigger-menu": HTMLElement;
  }
}
