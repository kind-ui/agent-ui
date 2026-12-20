import { defineToolFrame, type KindToolFrameElement } from "../../../../src/web/tool-frame.js";
import { expose } from "../../shared/expose.js";
import { forecastCall, frameHost, invalidResource, viewResource } from "../../shared/sandbox-frames.js";

const { host, onToolCall, onMessage } = frameHost();
expose({ kindHost: host });

const place = (root: HTMLElement, set: (frame: KindToolFrameElement) => void) => {
  defineToolFrame();
  const frame = document.createElement("kind-tool-frame");
  frame.id = "frame";
  frame.className = "m-4 w-[36rem] max-w-[calc(100vw-2rem)]";
  frame.label = "Weather";
  set(frame);
  root.append(frame);
};

export const cases = {
  basic: (root: HTMLElement) =>
    place(root, (frame) => {
      frame.resource = viewResource;
      frame.call = forecastCall;
      frame.theme = "dark";
      frame.canCallTools = true;
      frame.canSendMessages = true;
      frame.addEventListener("frametoolcall", (event) =>
        event.detail.waitUntil(Promise.resolve(onToolCall(event.detail.value))),
      );
      frame.addEventListener("framemessage", (event) => onMessage(event.detail.value));
    }),
  invalid: (root: HTMLElement) =>
    place(root, (frame) => {
      frame.resource = invalidResource;
    }),
  proxy: (root: HTMLElement, params: URLSearchParams) =>
    place(root, (frame) => {
      frame.resource = viewResource;
      frame.proxy = params.get("proxy") ?? "";
    }),
};
