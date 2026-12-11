import { createSignal } from "solid-js";
import { ApprovalMode } from "@/components/ui/solid/approval-mode";

export default function ApprovalModeExample() {
  const [value, setValue] = createSignal("ask");

  return <ApprovalMode value={value()} onValueChange={setValue} learnMoreHref="#agent" />;
}
