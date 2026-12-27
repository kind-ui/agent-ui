import type { StepGroupItem } from "../../types/index.js";
import { aggregateStatus } from "../aggregate.js";
import { type StepApi, type StepOptions, type StepState, stepBase } from "../step/base.js";

export const stepGroupDisclosure = <
  State extends StepState,
  Api extends StepApi,
  Options extends StepOptions & { items?: StepGroupItem[] },
>(
  kind: string,
) =>
  stepBase<State, Api, Options>({
    kind,
    status: (options) => aggregateStatus(options.items?.map((item) => item.status) ?? []),
    announcement: () => undefined,
    nextOpen: ({ status, open, userToggled, autoOpen }) => {
      if (autoOpen === "never") return open;
      if (status === "awaiting-input") return true;
      return status === "running" && !userToggled ? true : open;
    },
  });
