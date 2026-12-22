import { defineFacts } from "../../../../src/web/facts.js";
import { facts, nextFacts } from "../../shared/facts.js";

const page =
  ({ columns }: { columns?: number } = {}) =>
  (root: HTMLElement) => {
    defineFacts();
    const container = document.createElement("div");
    container.className = "w-full max-w-[40rem] p-6";
    const element = document.createElement("kind-facts");
    element.id = "facts";
    if (columns) element.columns = columns;
    container.append(element);
    root.append(container);
    element.items = facts;
    Object.assign(window, {
      kindHost: {
        add: () => {
          element.items = nextFacts.add(element.items ?? []);
        },
        edit: () => {
          element.items = nextFacts.edit(element.items ?? []);
        },
      },
    });
  };

export const cases = { all: page(), two: page({ columns: 2 }) };
