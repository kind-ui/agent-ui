import { defineConnectors } from "../../../../src/web/connectors.js";
import { applyToolsChange, connectorsHost, initialConnectors } from "../../shared/connectors.js";

const { host, change, signIn } = connectorsHost();

const page =
  (refusing = false) =>
  (root: HTMLElement) => {
    defineConnectors();
    const wrapper = document.createElement("div");
    wrapper.className = "p-6";
    const connectors = document.createElement("kind-connectors");
    connectors.id = "connectors";
    connectors.canToggle = true;
    connectors.canSignIn = true;
    connectors.connectors = initialConnectors;
    connectors.addEventListener("toolschange", (event) => {
      change(event.detail.value, event.detail);
      if (refusing) event.preventDefault();
      else connectors.connectors = applyToolsChange(connectors.connectors ?? [], event.detail.value);
    });
    connectors.addEventListener("signin", (event) => signIn(event.detail.value, { source: "mouse" }));
    wrapper.append(connectors);
    root.append(wrapper);
    Object.assign(window, { kindHost: host });
  };

export const cases = { all: page(), refusing: page(true) };
