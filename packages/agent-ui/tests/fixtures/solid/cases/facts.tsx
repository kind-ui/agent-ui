import { createSignal, onSettled } from "solid-js";
import { Facts } from "../../../../src/solid/facts.js";
import { expose } from "../../shared/expose.js";
import { facts as initial, nextFacts } from "../../shared/facts.js";

function Page(props: { columns?: number }) {
  const [facts, setFacts] = createSignal(initial);
  onSettled(() =>
    expose({ kindHost: { add: () => setFacts(nextFacts.add), edit: () => setFacts(nextFacts.edit) } }),
  );
  return (
    <div class="w-full max-w-[40rem] p-6">
      <Facts id="facts" items={facts()} columns={props.columns} />
    </div>
  );
}

export const cases = {
  all: () => <Page />,
  two: () => <Page columns={2} />,
};
