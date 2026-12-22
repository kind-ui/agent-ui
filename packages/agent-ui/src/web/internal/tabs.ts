import "@ui-sdk/web/tabs";

const classes = [
  "contents",
  "[&_[data-slot=tabs]]:flex",
  "[&_[data-slot=tabs]]:flex-col",
  "[&_[data-slot=tabs]]:gap-3",
  "[&_[data-slot=tabs]]:data-[orientation=vertical]:flex-row",
  "[&_[data-slot=tabs-list]]:inline-flex",
  "[&_[data-slot=tabs-list]]:items-center",
  "[&_[data-slot=tabs-list]]:gap-0.5",
  "[&_[data-slot=tabs-list]]:self-start",
  "[&_[data-slot=tabs-list]]:data-[orientation=vertical]:flex-col",
  "[&_[data-slot=tabs-list]]:data-[orientation=vertical]:items-stretch",
  "[&_[data-slot=tabs-tab]]:inline-flex",
  "[&_[data-slot=tabs-tab]]:h-[var(--kind-control-height-sm)]",
  "[&_[data-slot=tabs-tab]]:items-center",
  "[&_[data-slot=tabs-tab]]:justify-center",
  "[&_[data-slot=tabs-tab]]:gap-1.5",
  "[&_[data-slot=tabs-tab]]:rounded-[var(--kind-radius-full)]",
  "[&_[data-slot=tabs-tab]]:px-3",
  "[&_[data-slot=tabs-tab]]:text-[length:var(--kind-text-sm)]/[var(--kind-text-sm-leading)]",
  "[&_[data-slot=tabs-tab]]:font-medium",
  "[&_[data-slot=tabs-tab]]:whitespace-nowrap",
  "[&_[data-slot=tabs-tab]]:text-[var(--kind-color-muted)]",
  "[&_[data-slot=tabs-tab]]:outline-hidden",
  "[&_[data-slot=tabs-tab]]:hover:bg-[var(--kind-color-hover)]",
  "[&_[data-slot=tabs-tab]]:hover:text-[var(--kind-color-fg)]",
  "[&_[data-slot=tabs-tab]]:focus-visible:[outline:var(--kind-focus-ring)]",
  "[&_[data-slot=tabs-tab]]:focus-visible:[outline-offset:var(--kind-focus-offset)]",
  "[&_[data-slot=tabs-tab]]:data-selected:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=tabs-tab]]:data-selected:text-[var(--kind-color-fg)]",
  "[&_[data-slot=tabs-tab]]:data-disabled:cursor-not-allowed",
  "[&_[data-slot=tabs-tab]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=tabs-panel]]:block",
  "[&_[data-slot=tabs-panel]]:rounded-[var(--kind-radius-md)]",
  "[&_[data-slot=tabs-panel]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=tabs-panel]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=tabs-panel]]:outline-hidden",
  "[&_[data-slot=tabs-panel]]:focus-visible:[outline:var(--kind-focus-ring)]",
  "[&_[data-slot=tabs-panel]]:focus-visible:[outline-offset:var(--kind-focus-offset)]",
];

export function defineInternalTabs(): void {
  if (customElements.get("kind-internal-tabs")) return;
  customElements.define(
    "kind-internal-tabs",
    class extends HTMLElement {
      connectedCallback(): void {
        this.classList.add(...classes);
      }
    },
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-internal-tabs": HTMLElement;
  }
}
