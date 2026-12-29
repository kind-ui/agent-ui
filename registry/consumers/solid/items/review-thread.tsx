import { ReviewThread } from "../components/ui/solid/review-thread.js";

export default function ReviewThreadItem() {
  return <ReviewThread thread={{ id: "t1", title: "Plan", comments: [{ id: "c1", body: "Looks good." }] }} />;
}
