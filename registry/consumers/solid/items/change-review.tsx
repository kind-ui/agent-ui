import { ChangeReview } from "../components/ui/solid/change-review.js";

export default function ChangeReviewItem() {
  return <ChangeReview files={[{ path: "src/app.ts", before: "const a = 1;\n", after: "const a = 2;\n" }]} />;
}
