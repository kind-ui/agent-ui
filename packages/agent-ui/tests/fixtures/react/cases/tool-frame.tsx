import { ToolFrame } from "../../../../src/react/tool-frame.js";
import { expose } from "../../shared/expose.js";
import { forecastCall, frameHost, invalidResource, viewResource } from "../../shared/sandbox-frames.js";

const { host, onToolCall, onMessage } = frameHost();
expose({ kindHost: host });

const CLASS = "m-4 w-[36rem] max-w-[calc(100vw-2rem)]";

export const cases = {
  basic: () => (
    <ToolFrame
      id="frame"
      label="Weather"
      resource={viewResource}
      call={forecastCall}
      theme="dark"
      onToolCall={onToolCall}
      onMessage={onMessage}
      className={CLASS}
    />
  ),
  invalid: () => <ToolFrame id="frame" label="Weather" resource={invalidResource} className={CLASS} />,
  proxy: (params: URLSearchParams) => (
    <ToolFrame
      id="frame"
      label="Weather"
      resource={viewResource}
      proxy={params.get("proxy") ?? ""}
      className={CLASS}
    />
  ),
};
