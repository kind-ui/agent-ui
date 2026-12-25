import { Toaster, toast } from "../components/ui/solid/toaster.js";

// An empty Toaster draws nothing.
toast("Saved");

export default function ToasterItem() {
  return <Toaster />;
}
