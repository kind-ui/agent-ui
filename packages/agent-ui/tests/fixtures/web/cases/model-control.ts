import { defineModelControl } from "../../../../src/web/model-control.js";
import {
  contextWindows,
  controlHost,
  levels,
  managedSettings,
  modelActions,
  moreModels,
  settings,
} from "../../shared/model-control.js";
import { costModels } from "../../shared/model-selector.js";

const { host, record } = controlHost();

const page =
  ({ refusing = false, controlled = false }: { refusing?: boolean; controlled?: boolean } = {}) =>
  (root: HTMLElement) => {
    defineModelControl();
    const wrapper = Object.assign(document.createElement("div"), { className: "p-6" });
    const control = document.createElement("kind-model-control");
    control.id = "control";
    control.models = moreModels;
    control.levels = levels;
    control.contextWindows = contextWindows;
    control.settings = settings;
    control.defaultModel = "opus";
    control.defaultEffort = "medium";
    control.defaultContextWindow = "1m";
    control.defaultValues = { fast: false };
    control.actions = modelActions;
    control.canRun = true;
    if (controlled) {
      const button = Object.assign(document.createElement("button"), {
        type: "button",
        textContent: "Open effort",
      });
      button.addEventListener("click", () => {
        control.openRow = "effort";
      });
      wrapper.append(button);
      control.shortcut = "mod+k";
      control.rowShortcuts = { effort: "mod+e" };
      control.triggerProps = { id: "model-button", "data-host-trigger": "model" };
    }
    control.addEventListener("modelchange", (event) => {
      record("model")(event.detail.value, event.detail);
      if (refusing) event.preventDefault();
    });
    control.addEventListener("effortchange", (event) => {
      record("effort")(event.detail.value, event.detail);
      if (refusing) event.preventDefault();
    });
    control.addEventListener("contextwindowchange", (event) =>
      record("context-window")(event.detail.value, event.detail),
    );
    control.addEventListener("valueschange", (event) =>
      record(event.detail.id)(event.detail.value[event.detail.id], event.detail),
    );
    control.addEventListener("modelaction", (event) => record("action")(event.detail.value, event.detail));
    wrapper.append(control);
    root.append(wrapper);
    Object.assign(window, { kindHost: host });
  };

const cost = (root: HTMLElement) => {
  defineModelControl();
  const wrapper = Object.assign(document.createElement("div"), { className: "p-6" });
  const control = document.createElement("kind-model-control");
  control.id = "control";
  control.models = costModels;
  control.defaultModel = "claude-sonnet-5.5";
  Object.assign(control, managedSettings);
  wrapper.append(control);
  root.append(wrapper);
};

export const cases = {
  cost,
  all: page(),
  controlled: page({ controlled: true }),
  refusing: page({ refusing: true }),
};
