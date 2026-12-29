import {
  type MenuPartState,
  type ModelControlOptions,
  type ModelControlTriggerState,
  modelControlPrimitive,
  type SettingsMenuContentState,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { MenuTrigger } from "@ui-sdk/solid/menu";
import { createParts } from "@ui-sdk/solid/primitive";
import { createMemo, omit, Show } from "solid-js";
import {
  childrenOr,
  KindMenu,
  KindMenuContent,
  KindMenuItemIcon,
  kindIcon,
  menuProps,
  menuTriggerProps,
} from "./internal/menu.js";
import { Kbd } from "./kbd.js";
import { SettingsMenuRows, type SettingsMenuSetting } from "./settings-menu.js";

const parts = createParts(modelControlPrimitive, { root: "div", trigger: "span", content: "div" });

type Icon = string | JSX.Element | (() => JSX.Element);

/** A model, whose `icon` is an image URL, an element such as an inline `svg`, or a function returning one. */
export type ModelControlModel = Omit<NonNullable<ModelControlOptions["models"]>[number], "icon"> & {
  icon?: Icon;
};

export type ModelControlProps = Omit<
  ComponentProps<typeof parts.Root>,
  "children" | "models" | "actions" | "settings"
> & {
  models?: ModelControlModel[];
  /** Items after the models, like "Manage models". */
  actions?: (Omit<NonNullable<ModelControlOptions["actions"]>[number], "icon"> & { icon?: Icon })[];
  /** More rows: toggles before Model, choices after Context window. */
  settings?: SettingsMenuSetting[];
  children?: JSX.Element;
};

/**
 * One button for the model and its effort that opens one menu: your toggles, then Model,
 * Effort and Context window, each a submenu showing its value, then your own choices. Any `children` replace the
 * trigger and the content, inside UI SDK Menu.
 */
export function ModelControl(props: ModelControlProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {(menu: MenuPartState) => (
        <KindMenu {...menuProps(menu)}>{props.children ?? <DefaultParts />}</KindMenu>
      )}
    </parts.Root>
  );
}

function TriggerContent(props: { state: ModelControlTriggerState }) {
  const icon = createMemo(() => props.state.model.icon);
  return (
    <>
      <Show when={icon() !== undefined}>
        <KindMenuItemIcon>{kindIcon(icon())}</KindMenuItemIcon>
      </Show>
      <Show when={props.state.model.harness}>
        {(badge) => (
          <span data-kind-badge="" data-model-control-harness="">
            {badge()}
          </span>
        )}
      </Show>
      <span data-model-control-model="">{props.state.model.label}</span>
      <Show when={props.state.effort}>
        {(effort) => (
          <>
            {" "}
            <span data-model-control-effort="">{effort().label}</span>
          </>
        )}
      </Show>
      <Show when={props.state.shortcut}>{(keys) => <Kbd keys={keys()} aria-hidden="true" />}</Show>
      <span data-menu-chevron="" />
    </>
  );
}

export type ModelControlTriggerProps = Omit<ComponentProps<typeof MenuTrigger>, "children"> & {
  /** What the button shows: the model's icon and name, then its effort, by default. */
  children?: JSX.Element | ((state: ModelControlTriggerState) => JSX.Element);
};

/** Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, the model and the effort. */
export function ModelControlTrigger(props: ModelControlTriggerProps) {
  return (
    <parts.Trigger>
      {(state: ModelControlTriggerState) => (
        // Hidden from agents, which use the Model Control's own actions.
        <MenuTrigger
          {...state.attributes}
          {...menuTriggerProps(state)}
          data-agent-hidden=""
          {...omit(props, "children")}
        >
          {childrenOr(props.children, state, () => (
            <TriggerContent state={state} />
          ))}
        </MenuTrigger>
      )}
    </parts.Trigger>
  );
}

export type ModelControlContentProps = Omit<ComponentProps<typeof KindMenuContent>, "children"> & {
  /** What the menu holds, or a function of its rows: the rows by default. */
  children?: JSX.Element | ((state: SettingsMenuContentState) => JSX.Element);
};

/** The menu: UI SDK's `MenuContent` holding the rows unless you pass children. Props go to it. */
export function ModelControlContent(props: ModelControlContentProps) {
  return (
    <parts.Content>
      {(state: SettingsMenuContentState) => (
        <KindMenuContent
          align="start"
          sideOffset={6}
          aria-label={state.menuLabel}
          {...omit(props, "children")}
        >
          {childrenOr(props.children, state, () => (
            <SettingsMenuRows rows={state.rows} notes={state.notes} options={state} />
          ))}
        </KindMenuContent>
      )}
    </parts.Content>
  );
}

const DefaultParts = () => (
  <>
    <ModelControlTrigger />
    <ModelControlContent />
  </>
);
