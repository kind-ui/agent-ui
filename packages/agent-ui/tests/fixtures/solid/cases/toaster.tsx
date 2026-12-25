import type { MotionMode } from "@kind-ui/agent-ui/core";
import { For, onSettled } from "solid-js";
import { createToaster, Toaster } from "../../../../src/solid/toaster.js";
import { TOASTS, toasterHost } from "../../shared/toaster.js";

const queue = createToaster();
const { show, stack } = toasterHost(queue);

function Page(props: { stacked?: boolean; motion?: MotionMode }) {
  onSettled(() => {
    if (props.stacked) stack();
  });
  return (
    <div class="flex gap-2 p-6">
      <For each={TOASTS}>
        {([name, label]) => (
          <button id={name} type="button" onClick={() => show[name]()}>
            {label}
          </button>
        )}
      </For>
      <Toaster toaster={queue} motion={props.motion} />
    </div>
  );
}

export const cases = {
  all: () => <Page />,
  stack: () => <Page stacked />,
  reduced: () => <Page motion="reduced" />,
};
