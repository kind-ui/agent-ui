import { defineReviewThread } from "../../../../src/web/review-thread.js";
import { reviewThread, reviewThreadHost } from "../../shared/review-thread.js";

const page =
  ({ resolved = false }: { resolved?: boolean } = {}) =>
  (root: HTMLElement) => {
    defineReviewThread();
    const container = document.createElement("div");
    container.className = "w-[30rem] p-6";
    const element = document.createElement("kind-review-thread");
    element.id = "thread";
    element.thread = { ...reviewThread, resolved };
    const host = reviewThreadHost(
      () => element.thread ?? reviewThread,
      (next) => {
        element.thread = next;
      },
    );
    element.canReply = true;
    element.canResolve = true;
    element.canEditComment = true;
    element.canDeleteComment = true;
    element.addEventListener("reply", (event) => host.reply(event.detail.value));
    element.addEventListener("resolve", (event) => host.resolve(event.detail.value));
    element.addEventListener("editcomment", (event) => host.edit(event.detail.value));
    element.addEventListener("deletecomment", (event) => host.remove(event.detail.value));
    container.append(element);
    root.append(container);
  };

export const cases = {
  all: page(),
  resolved: page({ resolved: true }),
};
