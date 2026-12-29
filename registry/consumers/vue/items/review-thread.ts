import { h } from "vue";
import { ReviewThread } from "../components/ui/vue/review-thread.js";

export default () =>
  h(ReviewThread, { thread: { id: "t1", title: "Plan", comments: [{ id: "c1", body: "Looks good." }] } });
