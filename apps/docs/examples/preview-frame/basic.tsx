import { PreviewFrame } from "@/components/ui/preview-frame";
import { page } from "./page";

export default function PreviewFrameExample() {
  return <PreviewFrame label="Release notes" html={page} className="w-full" />;
}
