import { h } from "vue";
import { Connectors } from "../components/ui/vue/connectors.js";

export default () =>
  h(Connectors, {
    connectors: [
      {
        id: "github",
        name: "GitHub",
        status: "connected",
        tools: [{ id: "search_issues", name: "Search issues", enabled: true }],
      },
    ],
  });
