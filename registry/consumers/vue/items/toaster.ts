import { h } from "vue";
import { Toaster, toast } from "../components/ui/vue/toaster.js";

// An empty Toaster draws nothing.
toast("Saved");

export default () => h(Toaster);
