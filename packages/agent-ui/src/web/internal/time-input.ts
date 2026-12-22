import "@ui-sdk/web/time-input";

const classes = [
  "contents",
  "[&_[data-slot=time-input]]:inline-flex",
  "[&_[data-slot=time-input]]:box-border",
  "[&_[data-slot=time-input]]:min-h-[var(--kind-control-height-lg)]",
  "[&_[data-slot=time-input]]:items-center",
  "[&_[data-slot=time-input]]:rounded-[var(--kind-radius-lg)]",
  "[&_[data-slot=time-input]]:border",
  "[&_[data-slot=time-input]]:border-[var(--kind-color-border)]",
  "[&_[data-slot=time-input]]:bg-[var(--kind-color-surface)]",
  "[&_[data-slot=time-input]]:px-3",
  "[&_[data-slot=time-input]]:text-[length:var(--kind-text-md)]/5",
  "[&_[data-slot=time-input]]:text-[var(--kind-color-fg)]",
  "[&_[data-slot=time-input]]:tabular-nums",
  "[&_[data-slot=time-input]]:data-disabled:opacity-[var(--kind-disabled-opacity)]",
  "[&_[data-slot=time-input]]:data-invalid:border-[var(--kind-color-danger)]",
  "[&_[data-slot=time-input]]:data-readonly:text-[var(--kind-color-muted)]",
  "[&_[data-slot=time-input-segment]]:rounded-[var(--kind-radius-sm)]",
  "[&_[data-slot=time-input-segment]]:px-px",
  "[&_[data-slot=time-input-segment]]:box-content",
  "[&_[data-slot=time-input-segment]]:w-[2ch]",
  "[&_[data-slot=time-input-segment]]:text-center",
  "[&_[data-slot=time-input-segment]]:data-[type=dayPeriod]:w-[2.5ch]",
  "[&_[data-slot=time-input-segment]]:outline-hidden",
  "[&_[data-slot=time-input-segment]]:focus:bg-[var(--kind-color-selected)]",
  "[&_[data-slot=time-input-segment]]:data-empty:text-[var(--kind-color-muted)]",
  "[&_[data-slot=time-input-segment]]:m-0",
  "[&_[data-slot=time-input-segment]]:border-0",
  "[&_[data-slot=time-input-segment]]:bg-transparent",
  "[&_[data-slot=time-input-segment]]:[font:inherit]",
  "[&_[data-slot=time-input-segment]]:text-inherit",
  "[&_[data-slot=time-input-segment]]:placeholder:text-[var(--kind-color-muted)]",
];

export function defineInternalTimeInput(): void {
  if (customElements.get("kind-internal-time-input")) return;
  customElements.define(
    "kind-internal-time-input",
    class extends HTMLElement {
      connectedCallback(): void {
        this.classList.add(...classes);
      }
    },
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-internal-time-input": HTMLElement;
  }
}
