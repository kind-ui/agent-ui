import { h } from "vue";
import { PreviewFrame } from "../components/ui/vue/preview-frame.js";

export default () => h(PreviewFrame, { html: "<p>Hello from the preview.</p>" });
