import {
  elementMessages,
  TOASTER_MESSAGES,
  type ToasterOptions,
  type ToastSource,
  toastRegionQueue,
  translate,
} from "@kind-ui/agent-ui/core";
import { createToaster, type toast } from "@ui-sdk/web/toast";
import "@ui-sdk/web/toast";

export { createToaster, toast } from "@ui-sdk/web/toast";

const MARKS = {
  success: "complete",
  error: "error",
  warning: "warning",
  info: "info",
  loading: "running",
} as const;

const TEMPLATE =
  "<template><ui-toast>" +
  '<span data-toast-icon="" data-status-mark="" aria-hidden="true" hidden></span>' +
  '<div data-toast-text=""><ui-toast-title></ui-toast-title><ui-toast-description></ui-toast-description></div>' +
  '<ui-toast-action><button data-kind-button="secondary" data-kind-size="sm"></button></ui-toast-action>' +
  '<ui-toast-close><button data-kind-button="" data-kind-size="sm"></button></ui-toast-close>' +
  '<ui-toast-close><button data-toast-dismiss="" data-kind-icon-button="" data-kind-size="sm"></button></ui-toast-close>' +
  "</ui-toast></template>";

const ATTRIBUTES = [
  "side",
  "align",
  "max-visible",
  "expanded",
  "shortcut",
  "pending-announcement",
  "label",
  "motion",
] as const;

type ToastQueue = typeof toast;

type ToastItem = ReturnType<ToastQueue["toasts"]>[number];

type Region = HTMLElement & {
  toaster?: ToastQueue | undefined;
  renderToast?: (item: ToastItem, el: HTMLElement) => void;
};

// The button's text, then the mark that shows only while its call is pending (controls.css).
const label = (button: Element, content: unknown, motion: string) => {
  const mark = button.querySelector(":scope > [data-kind-pending-mark]");
  const first = button.firstChild;
  const same = typeof content === "string" ? first?.textContent === content : first === content;
  if (mark && same) return;
  const next = mark ?? document.createElement("span");
  for (const [name, value] of [
    ["data-kind-pending-mark", ""],
    ["data-status-mark", ""],
    ["data-status", "running"],
    ["data-motion", motion],
    ["aria-hidden", "true"],
  ] as const)
    next.setAttribute(name, value);
  button.replaceChildren(content as string | Node, next);
};

// `@ui-sdk/web` fills only an empty button, so a link action is written here, on a part of its own.
const setAction = (el: HTMLElement, action: ToastItem["action"], motion: string) => {
  let part = el.querySelector<HTMLElement>("ui-toast-action");
  if (!part) return;
  if (!action) {
    part.hidden = true;
    return;
  }
  const tag = action.href ? "a" : "button";
  let target = part.firstElementChild;
  if (target?.localName !== tag) {
    target = document.createElement(tag);
    target.setAttribute("data-kind-button", "secondary");
    target.setAttribute("data-kind-size", "sm");
    if (tag === "button") target.setAttribute("type", "button");
    const next = document.createElement("ui-toast-action");
    next.append(target);
    part.replaceWith(next);
    part = next;
  }
  part.hidden = false;
  if (action.href) target.setAttribute("href", action.href);
  label(target, action.label, motion);
};

const renderToast = (item: ToastItem, el: HTMLElement, motion: string) => {
  const icon = el.querySelector<HTMLElement>("[data-toast-icon]");
  if (icon) {
    icon.hidden = item.type === "default";
    icon.dataset.motion = motion;
    if (item.type !== "default") icon.dataset.status = MARKS[item.type];
  }
  const dismiss = el.querySelector<HTMLElement>("[data-toast-dismiss]");
  if (dismiss) dismiss.hidden = item.dismissible === false;
  setAction(el, item.action, motion);
  const cancel = el.querySelector("ui-toast-close > button:not([data-toast-dismiss])");
  if (cancel && item.cancel) label(cancel, item.cancel.label, motion);
};

/**
 * `<kind-toaster side="top">` shows the toasts of `toast()`, or of a `createToaster()` queue or a `ToastSource` set
 * as its `toaster` property. Attributes are the region's own (`side`, `align`, `max-visible`, `expanded`, `shortcut`,
 * where `shortcut=""` leaves the key to your app, `pending-announcement`), plus `label` (its name) and `motion`.
 * It fires `toastremove` with the toast's id as `detail.value` once a toast has left the page, after its exit.
 */
export function defineToaster(): void {
  if (customElements.get("kind-toaster")) return;
  customElements.define(
    "kind-toaster",
    class extends HTMLElement implements KindToasterElement {
      static observedAttributes = ATTRIBUTES;
      #region: Region | undefined;
      #toaster: ToastQueue | ToastSource<unknown> | undefined;
      #messages: ToasterOptions["messages"];
      #labels: ToasterOptions["labels"];
      #removals = new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.removedNodes) {
            const id = node instanceof HTMLElement ? this.#shown.get(node) : undefined;
            if (id === undefined) continue;
            this.#shown.delete(node as HTMLElement);
            queueMicrotask(() => {
              if (!(node as HTMLElement).isConnected)
                this.dispatchEvent(new CustomEvent("toastremove", { detail: { value: id } }));
            });
          }
      });
      #shown = new WeakMap<HTMLElement, string>();
      declare renderContent: ((toast: ToastItem, container: HTMLElement) => void) | undefined;

      get messages() {
        return this.#messages;
      }

      set messages(messages: ToasterOptions["messages"]) {
        this.#messages = messages;
        this.reconfigure();
      }

      get labels() {
        return this.#labels;
      }

      set labels(labels: ToasterOptions["labels"]) {
        this.#labels = labels;
        this.reconfigure();
      }

      #dismissLabel() {
        return translate(TOASTER_MESSAGES, { messages: elementMessages(this), labels: this.labels })(
          "dismiss",
        );
      }

      reconfigure(): void {
        const dismiss = this.#dismissLabel();
        for (const button of this.#region?.querySelectorAll("[data-toast-dismiss]") ?? []) {
          button.ariaLabel = dismiss;
        }
      }

      get toaster(): ToastQueue | ToastSource<unknown> | undefined {
        return this.#toaster;
      }

      set toaster(queue: ToastQueue | ToastSource<unknown> | undefined) {
        this.#toaster = queue;
        if (this.#region) this.#region.toaster = toastRegionQueue(queue, createToaster);
      }

      connectedCallback(): void {
        for (const key of ["messages", "labels"] as const) {
          if (!Object.hasOwn(this, key)) continue;
          if (key === "messages") {
            const value = this.messages;
            delete (this as Partial<KindToasterElement>).messages;
            this.messages = value;
          } else {
            const value = this.labels;
            delete (this as Partial<KindToasterElement>).labels;
            this.labels = value;
          }
        }
        // A `toaster` set before the element was defined sits on it as a plain property.
        if (Object.hasOwn(this, "toaster")) {
          const queue = this.toaster;
          delete (this as Partial<KindToasterElement>).toaster;
          this.toaster = queue;
        }
        this.classList.add("contents");
        if (this.#region) {
          this.reconfigure();
          return;
        }
        // A cloned or restored page's copy of the region, which would show each toast twice.
        this.querySelector(":scope > ui-toast-region")?.remove();
        const region = document.createElement("ui-toast-region") as Region;
        region.setAttribute("data-kind-toaster", "");
        this.#region = region;
        for (const name of ATTRIBUTES) this.#forward(name);
        region.innerHTML = TEMPLATE;
        const dismiss = region.querySelector("template")?.content.querySelector("[data-toast-dismiss]");
        if (dismiss) dismiss.ariaLabel = this.#dismissLabel();
        region.renderToast = (item, el) => {
          this.#shown.set(el, item.id);
          renderToast(item, el, region.dataset.motion ?? "auto");
          const text = el.querySelector<HTMLElement>("[data-toast-text]");
          if (text && this.renderContent) this.renderContent(item, text);
          const button = el.querySelector("[data-toast-dismiss]");
          if (button) button.ariaLabel = this.#dismissLabel();
        };
        if (this.#toaster) region.toaster = toastRegionQueue(this.#toaster, createToaster);
        this.append(region);
        this.#removals.observe(region, { childList: true, subtree: true });
      }

      attributeChangedCallback(name: (typeof ATTRIBUTES)[number]): void {
        if (this.#region) this.#forward(name);
      }

      #forward(name: (typeof ATTRIBUTES)[number]): void {
        const region = this.#region;
        if (!region) return;
        const value = this.getAttribute(name);
        if (name === "label") region.ariaLabel = value;
        else if (name === "motion") region.setAttribute("data-motion", value ?? "auto");
        else if (value === null) region.removeAttribute(name);
        else region.setAttribute(name, value);
      }
    },
  );
}

export interface KindToasterElement extends HTMLElement, Pick<ToasterOptions, "messages" | "labels"> {
  /** The queue it shows, or your app's own toast manager as a `ToastSource`. Defaults to the shared `toast`. */
  toaster: ToastQueue | ToastSource<unknown> | undefined;
  /**
   * Fills each toast's text in place of its title and description, like a progress bar or a link. It gets the toast
   * and the toast's `[data-toast-text]` element, each time the toast renders.
   */
  renderContent: ((toast: ToastItem, container: HTMLElement) => void) | undefined;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-toaster": KindToasterElement;
  }
}
