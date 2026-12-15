import { AbstractChat } from "ai";

export const listen = (element: HTMLElement, send: () => void) =>
  element.addEventListener("composersubmit", send);
export { AbstractChat };
