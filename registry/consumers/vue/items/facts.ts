import { h } from "vue";
import { Facts } from "../components/ui/vue/facts.js";

export default () => h(Facts, { items: [{ label: "Weight", value: "1.2 kg" }] });
