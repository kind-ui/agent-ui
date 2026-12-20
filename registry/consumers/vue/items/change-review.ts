import { h } from "vue";
import { ChangeReview } from "../components/ui/vue/change-review.js";

export default () =>
  h(ChangeReview, {
    files: [{ path: "src/app.ts", before: "const a = 1;\n", after: "const a = 2;\n" }],
  });
