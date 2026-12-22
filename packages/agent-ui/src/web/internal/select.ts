import "@ui-sdk/web/select";

const classes = [
  "contents",
  "[&_[data-slot=select-label]]:text-[length:var(--kind-text-sm)]/[var(--kind-text-sm-leading)]",
  "[&_[data-slot=select-label]]:font-medium",
  "[&_[data-slot=select-label]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=select-label]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=select-trigger]]:inline-flex",
  "[&_[data-slot=select-trigger]]:h-[var(--kind-trigger-height)]",
  "[&_[data-slot=select-trigger]]:max-w-full",
  "[&_[data-slot=select-trigger]]:items-center",
  "[&_[data-slot=select-trigger]]:gap-1.5",
  "[&_[data-slot=select-trigger]]:rounded-[var(--kind-radius-full)]",
  "[&_[data-slot=select-trigger]]:ps-3",
  "[&_[data-slot=select-trigger]]:pe-2.5",
  "[&_[data-slot=select-trigger]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=select-trigger]]:font-medium",
  "[&_[data-slot=select-trigger]]:text-[var(--kind-color-muted)]",
  "[&_[data-slot=select-trigger]]:hover:bg-[var(--kind-color-hover)]",
  "[&_[data-slot=select-trigger]]:hover:text-[var(--kind-color-fg)]",
  "[&_[data-slot=select-trigger]]:data-open:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=select-trigger]]:data-open:text-[var(--kind-color-fg)]",
  "[&_[data-slot=select-trigger]]:focus-visible:[outline:var(--kind-focus-ring)]",
  "[&_[data-slot=select-trigger]]:focus-visible:[outline-offset:var(--kind-focus-offset)]",
  "[&_[data-slot=select-trigger]]:data-disabled:cursor-not-allowed",
  "[&_[data-slot=select-trigger]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=select-trigger]]:[&_svg]:size-[var(--kind-icon-size)]",
  "[&_[data-slot=select-trigger]]:[&_svg]:shrink-0",
  "[&_[data-slot=select-trigger]]:after:ms-0.5",
  "[&_[data-slot=select-trigger]]:after:size-1.5",
  "[&_[data-slot=select-trigger]]:after:shrink-0",
  "[&_[data-slot=select-trigger]]:after:-translate-y-0.5",
  "[&_[data-slot=select-trigger]]:after:rotate-45",
  "[&_[data-slot=select-trigger]]:after:border-r-[1.5px]",
  "[&_[data-slot=select-trigger]]:after:border-b-[1.5px]",
  "[&_[data-slot=select-trigger]]:after:border-current",
  "[&_[data-slot=select-value]]:min-w-0",
  "[&_[data-slot=select-value]]:truncate",
  "[&_[data-slot=select-content]]:z-50",
  "[&_[data-slot=select-content]]:max-h-[var(--available-height)]",
  "[&_[data-slot=select-content]]:min-w-[max(var(--anchor-width),10rem)]",
  "[&_[data-slot=select-content]]:overflow-y-auto",
  "[&_[data-slot=select-content]]:rounded-[var(--kind-popup-radius)]",
  "[&_[data-slot=select-content]]:bg-[var(--kind-color-raised)]",
  "[&_[data-slot=select-content]]:p-[var(--kind-popup-padding)]",
  "[&_[data-slot=select-content]]:text-[length:var(--kind-text-sm)]/[var(--kind-text-sm-leading)]",
  "[&_[data-slot=select-content]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=select-content]]:shadow-[var(--kind-shadow-popover)]",
  "[&_[data-slot=select-content]]:outline-hidden",
  "[&_[data-slot=select-content]]:data-[presentation=sheet]:w-full",
  "[&_[data-slot=select-content]]:data-[presentation=sheet]:max-w-none",
  "[&_[data-slot=select-content]]:data-[presentation=sheet]:rounded-b-none",
  "[&_[data-slot=select-content]]:data-[presentation=sheet]:pb-[max(0.5rem,env(safe-area-inset-bottom))]",
  "[&_[data-slot=select-item]]:flex",
  "[&_[data-slot=select-item]]:cursor-default",
  "[&_[data-slot=select-item]]:select-none",
  "[&_[data-slot=select-item]]:items-center",
  "[&_[data-slot=select-item]]:gap-2",
  "[&_[data-slot=select-item]]:rounded-[var(--kind-radius-md)]",
  "[&_[data-slot=select-item]]:min-h-[var(--kind-menu-row-height)]",
  "[&_[data-slot=select-item]]:px-2.5",
  "[&_[data-slot=select-item]]:py-[calc((var(--kind-menu-row-height)_-_1.25rem)/2)]",
  "[&_[data-slot=select-item]]:outline-hidden",
  "[&_[data-slot=select-item]]:data-highlighted:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=select-item]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=select-item-indicator]]:ms-auto",
  "[&_[data-slot=select-item-indicator]]:inline-flex",
  "[&_[data-slot=select-item-indicator]]:h-5",
  "[&_[data-slot=select-item-indicator]]:w-4",
  "[&_[data-slot=select-item-indicator]]:shrink-0",
  "[&_[data-slot=select-item-indicator]]:items-center",
  "[&_[data-slot=select-item-indicator]]:justify-center",
  "[&_[data-slot=select-item-indicator]]:text-[var(--kind-color-accent)]",
  "[&_[data-slot=select-item-indicator]]:[&_svg]:size-4",
];

export function defineInternalSelect(): void {
  if (customElements.get("kind-internal-select")) return;
  customElements.define(
    "kind-internal-select",
    class extends HTMLElement {
      connectedCallback(): void {
        this.classList.add(...classes);
      }
    },
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-internal-select": HTMLElement;
  }
}
