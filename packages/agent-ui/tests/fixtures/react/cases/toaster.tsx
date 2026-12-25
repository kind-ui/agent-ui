import type { MotionMode } from "@kind-ui/agent-ui/core";
import { useEffect } from "react";
import { createToaster, Toaster } from "../../../../src/react/toaster.js";
import { TOASTS, toasterHost } from "../../shared/toaster.js";

const queue = createToaster();
const { show, stack } = toasterHost(queue);

function Page({ stacked = false, motion }: { stacked?: boolean; motion?: MotionMode }) {
  useEffect(() => {
    if (stacked) stack();
  }, [stacked]);
  return (
    <div className="flex gap-2 p-6">
      {TOASTS.map(([name, label]) => (
        <button key={name} id={name} type="button" onClick={show[name]}>
          {label}
        </button>
      ))}
      <Toaster toaster={queue} motion={motion} />
    </div>
  );
}

export const cases = {
  all: () => <Page />,
  stack: () => <Page stacked />,
  reduced: () => <Page motion="reduced" />,
};
