import "@ui-sdk/web/dialog";

const classes = [
  "contents",
  "[&_[data-slot=dialog-trigger]]:inline-flex",
  "[&_[data-slot=dialog-trigger]]:h-[var(--kind-control-height)]",
  "[&_[data-slot=dialog-trigger]]:items-center",
  "[&_[data-slot=dialog-trigger]]:justify-center",
  "[&_[data-slot=dialog-trigger]]:gap-1.5",
  "[&_[data-slot=dialog-trigger]]:rounded-[var(--kind-radius-full)]",
  "[&_[data-slot=dialog-trigger]]:px-3.5",
  "[&_[data-slot=dialog-trigger]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=dialog-trigger]]:font-medium",
  "[&_[data-slot=dialog-trigger]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=dialog-trigger]]:hover:bg-[var(--kind-color-hover)]",
  "[&_[data-slot=dialog-trigger]]:focus-visible:[outline:var(--kind-focus-ring)]",
  "[&_[data-slot=dialog-trigger]]:focus-visible:[outline-offset:var(--kind-focus-offset)]",
  "[&_[data-slot=dialog-trigger]]:data-disabled:cursor-not-allowed",
  "[&_[data-slot=dialog-trigger]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=dialog-trigger]]:data-pending:cursor-wait",
  "[&_[data-slot=dialog-trigger]]:active:bg-[var(--kind-color-pressed)]",
  "[&_[data-slot=dialog-trigger]]:data-open:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=dialog-backdrop]]:fixed",
  "[&_[data-slot=dialog-backdrop]]:inset-0",
  "[&_[data-slot=dialog-backdrop]]:z-50",
  "[&_[data-slot=dialog-backdrop]]:bg-[var(--kind-color-scrim)]",
  "[&_[data-slot=dialog-backdrop]]:backdrop-blur-[var(--kind-scrim-blur)]",
  "[&_[data-slot=dialog-content]]:fixed",
  "[&_[data-slot=dialog-content]]:inset-0",
  "[&_[data-slot=dialog-content]]:z-50",
  "[&_[data-slot=dialog-content]]:m-auto",
  "[&_[data-slot=dialog-content]]:flex",
  "[&_[data-slot=dialog-content]]:h-fit",
  "[&_[data-slot=dialog-content]]:max-h-[calc(100dvh-2rem)]",
  "[&_[data-slot=dialog-content]]:w-[min(32rem,calc(100%-2rem))]",
  "[&_[data-slot=dialog-content]]:flex-col",
  "[&_[data-slot=dialog-content]]:gap-2",
  "[&_[data-slot=dialog-content]]:overflow-y-auto",
  "[&_[data-slot=dialog-content]]:rounded-[var(--kind-dialog-radius)]",
  "[&_[data-slot=dialog-content]]:bg-[var(--kind-color-raised)]",
  "[&_[data-slot=dialog-content]]:p-6",
  "[&_[data-slot=dialog-content]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=dialog-content]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=dialog-content]]:shadow-[var(--kind-shadow-dialog)]",
  "[&_[data-slot=dialog-content]]:outline-hidden",
  "[&_[data-slot=dialog-title]]:m-0",
  "[&_[data-slot=dialog-title]]:block",
  "[&_[data-slot=dialog-title]]:text-[length:var(--kind-text-xl)]",
  "[&_[data-slot=dialog-title]]:font-semibold",
  "[&_[data-slot=dialog-title]]:leading-6",
  "[&_[data-slot=dialog-description]]:m-0",
  "[&_[data-slot=dialog-description]]:block",
  "[&_[data-slot=dialog-description]]:text-[var(--kind-color-muted)]",
  "[&_[data-slot=dialog-close]]:inline-flex",
  "[&_[data-slot=dialog-close]]:h-[var(--kind-control-height)]",
  "[&_[data-slot=dialog-close]]:items-center",
  "[&_[data-slot=dialog-close]]:justify-center",
  "[&_[data-slot=dialog-close]]:gap-1.5",
  "[&_[data-slot=dialog-close]]:rounded-[var(--kind-radius-full)]",
  "[&_[data-slot=dialog-close]]:px-3.5",
  "[&_[data-slot=dialog-close]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=dialog-close]]:font-medium",
  "[&_[data-slot=dialog-close]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=dialog-close]]:hover:bg-[var(--kind-color-hover)]",
  "[&_[data-slot=dialog-close]]:focus-visible:[outline:var(--kind-focus-ring)]",
  "[&_[data-slot=dialog-close]]:focus-visible:[outline-offset:var(--kind-focus-offset)]",
  "[&_[data-slot=dialog-close]]:data-disabled:cursor-not-allowed",
  "[&_[data-slot=dialog-close]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=dialog-close]]:data-pending:cursor-wait",
  "[&_[data-slot=dialog-close]]:active:bg-[var(--kind-color-pressed)]",
  "[&_[data-slot=dialog-close]]:self-end",
];

export function defineInternalDialog(): void {
  if (customElements.get("kind-internal-dialog")) return;
  customElements.define(
    "kind-internal-dialog",
    class extends HTMLElement {
      connectedCallback(): void {
        this.classList.add(...classes);
      }
    },
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-internal-dialog": HTMLElement;
  }
}
