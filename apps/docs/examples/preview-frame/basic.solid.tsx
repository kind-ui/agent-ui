import { PreviewFrame } from "@/components/ui/solid/preview-frame";
import { page } from "./page";

export default function PreviewFrameExample() {
  return <PreviewFrame label="Release notes" html={page} class="w-full" />;
}
