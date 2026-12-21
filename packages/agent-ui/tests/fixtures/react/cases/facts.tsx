import { useEffect, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Facts } from "../../../../src/react/facts.js";
import { facts as initial, nextFacts } from "../../shared/facts.js";

function Page({ columns }: { columns?: number }) {
  const [facts, setFacts] = useState(initial);
  useEffect(() => {
    Object.assign(window, {
      kindHost: { add: () => setFacts(nextFacts.add), edit: () => setFacts(nextFacts.edit) },
    });
  }, []);
  return (
    <div className="w-full max-w-[40rem] p-6">
      <Facts id="facts" items={facts} columns={columns} />
    </div>
  );
}

// Server markup, then the same markup once hydrated, so a spec can compare them.
function Hydrated() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = document.createElement("div");
    container.id = "hydrated";
    host.current?.append(container);
    const facts = <Facts items={initial} columns={2} />;
    const errors: string[] = [];
    container.innerHTML = renderToString(facts);
    const serverMarkup = container.innerHTML;
    const root = hydrateRoot(container, facts, { onRecoverableError: (error) => errors.push(String(error)) });
    requestAnimationFrame(() =>
      Object.assign(window, {
        kindServerMarkup: serverMarkup,
        kindClientMarkup: container.innerHTML,
        kindHydrationErrors: errors,
      }),
    );
    return () =>
      queueMicrotask(() => {
        root.unmount();
        container.remove();
      });
  }, []);
  return <div ref={host} />;
}

export const cases = {
  all: () => <Page />,
  two: () => <Page columns={2} />,
  hydrate: () => <Hydrated />,
};
