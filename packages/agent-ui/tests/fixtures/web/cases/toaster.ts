import { createToaster, defineToaster } from "../../../../src/web/toaster.js";
import { TOASTS, toasterHost } from "../../shared/toaster.js";

const queue = createToaster();
const { show, stack } = toasterHost(queue);

const page =
  ({ stacked = false, motion }: { stacked?: boolean; motion?: "reduced" } = {}) =>
  (root: HTMLElement) => {
    defineToaster();
    const wrapper = Object.assign(document.createElement("div"), { className: "flex gap-2 p-6" });
    for (const [name, label] of TOASTS) {
      const button = Object.assign(document.createElement("button"), {
        id: name,
        type: "button",
        textContent: label,
      });
      button.addEventListener("click", show[name]);
      wrapper.append(button);
    }
    const toaster = document.createElement("kind-toaster");
    toaster.toaster = queue;
    if (motion) toaster.setAttribute("motion", motion);
    wrapper.append(toaster);
    root.append(wrapper);
    if (stacked) stack();
  };

export const cases = {
  all: page(),
  stack: page({ stacked: true }),
  reduced: page({ motion: "reduced" }),
};
