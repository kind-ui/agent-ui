import {
  type ComposerSendMenuState,
  type ComposerSendMenuTriggerState,
  type ComposerSteerState,
  type ComposerTokenKinds,
  type ComposerTriggerRow,
  type ComposerTriggerSection,
  composerPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/solid/file-input";
import { MenuTrigger } from "@ui-sdk/solid/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/solid/popover";
import { createParts } from "@ui-sdk/solid/primitive";
import {
  type Token,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
} from "@ui-sdk/solid/token-input";
import {
  TriggerMenuGroup,
  TriggerMenuGroupLabel,
  TriggerMenuHint,
  TriggerMenuStatus,
} from "@ui-sdk/solid/trigger-menu";
import { children, For, omit, Show } from "solid-js";
import { Attachments, type AttachmentsProps } from "./attachments.js";
import {
  KindMenu,
  KindMenuContent,
  KindMenuItem,
  KindMenuSeparator,
  menuTriggerProps,
} from "./internal/menu.js";
import {
  KindTriggerMenu,
  KindTriggerMenuContent,
  KindTriggerMenuEmpty,
  KindTriggerMenuItem,
  KindTriggerMenuList,
} from "./internal/trigger-menu.js";

const parts = createParts(composerPrimitive, {
  root: "form",
  input: "div",
  "length-alert": "div",
  "trigger-menu": "div",
  "trigger-heading": "div",
  "trigger-back": "span",
  attachments: "div",
  submit: "button",
  steer: "button",
  "send-menu": "div",
  "send-menu-trigger": "span",
  controls: "div",
  "controls-more": "span",
  stop: "button",
  restored: "div",
  discard: "button",
  stash: "button",
  "restore-stash": "button",
});

export type ComposerProps = Omit<ComponentProps<typeof parts.Root>, "children"> & { children?: JSX.Element };

/**
 * A form whose content is a File Input drop zone: files attach by choosing, dropping, or pasting while focus is in it.
 * Name it with `aria-label`.
 */
export function Composer(props: ComposerProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {(state) => (
        <FileInput {...state.fileInput}>
          <FileInputDropzone>{props.children}</FileInputDropzone>
        </FileInput>
      )}
    </parts.Root>
  );
}

export type ComposerInputProps = ComponentProps<typeof TokenInputEditor> & {
  children?: JSX.Element;
  tokenKinds?: ComposerTokenKinds<JSX.Element, () => JSX.Element>;
};

/**
 * The prompt, a Token Input. Props go to its editor: name it with `aria-label`. Put `ComposerTriggerMenu` inside.
 * To cancel a key, like Enter, listen in the capture phase: the Token Input handles keys on its editor first.
 */
export function ComposerInput(props: ComposerInputProps) {
  const renderToken = (token: Token) => (
    <TokenInputToken>
      {props.tokenKinds?.[token.type]?.icon?.()}
      <Show when={props.tokenKinds?.[token.type]?.render} fallback={token.label}>
        {(render) => render()(token)}
      </Show>
      <TokenInputTokenRemove />
    </TokenInputToken>
  );
  return (
    <parts.Input>
      {(state) => (
        <>
          <TokenInput {...state.tokenInput} renderToken={renderToken}>
            <TokenInputEditor {...omit(props, "children", "tokenKinds")} />
            {props.children}
          </TokenInput>
          <Show when={state.hasLengthLimit}>
            <parts.LengthAlert />
          </Show>
        </>
      )}
    </parts.Input>
  );
}

const TriggerItem = (props: {
  row: ComposerTriggerRow;
  renderItem: ComposerTriggerMenuProps["renderItem"];
}) => (
  <KindTriggerMenuItem
    value={props.row.value}
    label={props.row.label}
    aria-label={props.row.label}
    title={props.row.description}
  >
    <Show when={!props.renderItem} fallback={props.renderItem?.(props.row)}>
      <span data-composer-trigger-label="">{props.row.label}</span>
      <Show when={props.row.description}>
        <span data-description="">{props.row.description}</span>
      </Show>
      <Show when={props.row.category}>
        <span data-composer-category="" aria-hidden="true" />
      </Show>
    </Show>
  </KindTriggerMenuItem>
);

/**
 * Suggests `mentions` after `@` and `commands` after `/` under their groups' headings; choosing one inserts a token.
 * A category lists its own items under its name, with Back.
 */
export type ComposerTriggerMenuProps = ComponentProps<typeof KindTriggerMenuContent> & {
  /** Replaces a suggestion's contents without replacing its selectable item. */
  renderItem?: (item: ComposerTriggerRow) => JSX.Element;
};

export function ComposerTriggerMenu(props: ComposerTriggerMenuProps) {
  return (
    <parts.TriggerMenu>
      {(menu) => (
        <KindTriggerMenu
          triggers={menu.triggers}
          editor={menu.editor}
          controller={menu.controller}
          onOpenChange={menu.onOpenChange}
          onSelect={menu.onSelect}
        >
          <TriggerMenuHint data-composer-trigger-hint="" />
          <TriggerMenuStatus data-composer-trigger-status="" />
          <KindTriggerMenuContent {...omit(props, "renderItem")} data-composer-trigger-popup="">
            <parts.TriggerHeading>
              {(heading) => (
                <>
                  <parts.TriggerBack />
                  {heading.label}
                </>
              )}
            </parts.TriggerHeading>
            <KindTriggerMenuEmpty>No matches</KindTriggerMenuEmpty>
            <KindTriggerMenuList>
              {(list) => (
                <For
                  each={list.items as (ComposerTriggerRow | ComposerTriggerSection)[]}
                  keyed={(entry) => ("type" in entry ? `group:${entry.label}` : entry.value)}
                >
                  {(entry) => (
                    <Show
                      when={"type" in entry() && (entry() as ComposerTriggerSection)}
                      fallback={
                        <TriggerItem row={entry() as ComposerTriggerRow} renderItem={props.renderItem} />
                      }
                    >
                      {(section) => (
                        <TriggerMenuGroup>
                          <TriggerMenuGroupLabel>{section().label}</TriggerMenuGroupLabel>
                          <For each={section().items} keyed={(row) => row.value}>
                            {(row) => <TriggerItem row={row()} renderItem={props.renderItem} />}
                          </For>
                        </TriggerMenuGroup>
                      )}
                    </Show>
                  )}
                </For>
              )}
            </KindTriggerMenuList>
          </KindTriggerMenuContent>
        </KindTriggerMenu>
      )}
    </parts.TriggerMenu>
  );
}

/** The draft's attachments or a list supplied by the host. */
export function ComposerAttachments(props: Omit<AttachmentsProps, "focusFallback" | "motion">) {
  return (
    <parts.Attachments items={props.items} onRemove={props.onRemove} onRetry={props.onRetry}>
      {(state) => (
        <Attachments
          aria-label="Attachments"
          {...omit(props, "items", "onRemove", "onRetry")}
          items={state.items}
          onRemove={state.onRemove}
          onRetry={state.onRetry}
          focusFallback={state.focusFallback}
          motion={state.motion}
        />
      )}
    </parts.Attachments>
  );
}

/** Opens the file picker. */
export function ComposerAttach(props: ComponentProps<typeof FileInputTrigger>) {
  return <FileInputTrigger aria-label="Attach files" {...props} />;
}

/** Empties a restored draft and removes it from `draftStorage`. */
export const ComposerDiscard = parts.Discard;
export const ComposerStash = parts.Stash;
export const ComposerRestoreStash = parts.RestoreStash;

/** "Draft restored" with Discard, shown while a draft restored from `draftStorage` is still unedited. */
export function ComposerRestored(props: ComponentProps<typeof parts.Restored>) {
  return (
    <parts.Restored {...omit(props, "children")}>
      {props.children ?? (
        <>
          <span>Draft restored</span>
          <ComposerDiscard>Discard</ComposerDiscard>
        </>
      )}
    </parts.Restored>
  );
}

/** Sends the draft. Hidden while a turn runs or Stop shows. */
export const ComposerSubmit = parts.Submit;
/**
 * Shown in Send's place while a submission is pending or a turn is `running`, when the composer has `onStop`. Quiet
 * while Send shows beside it.
 */
export const ComposerStop = parts.Stop;

export type ComposerSteerProps = ComponentProps<typeof parts.Steer>;

/** Send while a turn runs: "Steer" or "Queue" by `steerMode`, unless you pass children. */
export function ComposerSteer(props: ComposerSteerProps) {
  return (
    <parts.Steer {...omit(props, "children")}>
      {props.children ?? ((state: ComposerSteerState) => state.label)}
    </parts.Steer>
  );
}

export type ComposerSendMenuTriggerProps = ComponentProps<typeof MenuTrigger>;

/** Opens Send's menu: UI SDK's `MenuTrigger`, a chevron unless you pass children. */
export function ComposerSendMenuTrigger(props: ComposerSendMenuTriggerProps) {
  return (
    <parts.SendMenuTrigger>
      {(trigger: ComposerSendMenuTriggerState) => (
        // Hidden from agents, which use the composer's `steer`, `queue` and `stopAndSend`.
        <MenuTrigger {...menuTriggerProps(trigger)} data-agent-hidden="" {...omit(props, "children")}>
          {props.children ?? <span data-composer-chevron="" aria-hidden="true" />}
        </MenuTrigger>
      )}
    </parts.SendMenuTrigger>
  );
}

export type ComposerSendMenuProps = Omit<ComponentProps<typeof parts.SendMenu>, "children"> & {
  children?: JSX.Element;
};

/**
 * Send and its menu while a turn runs, shown once there's text when the composer has `onSteer`: Steer or Queue, and
 * a chevron offering Steer now, Queue for later and Stop and send, each with its keys. Put it beside `ComposerStop`.
 */
export function ComposerSendMenu(props: ComposerSendMenuProps) {
  return (
    <parts.SendMenu {...omit(props, "children")}>
      {(state: ComposerSendMenuState) => (
        <KindMenu
          controller={state.controller}
          open={state.open}
          onOpenChange={state.onOpenChange}
          onAction={state.onAction}
        >
          {props.children ?? (
            <>
              <ComposerSteer />
              <ComposerSendMenuTrigger />
              <KindMenuContent align="end" side="top" sideOffset={8} data-composer-send-menu="">
                <For each={state.items} keyed={(item) => item.value}>
                  {(item) => (
                    <>
                      <Show when={item().value === "stop-and-send"}>
                        <KindMenuSeparator />
                      </Show>
                      <KindMenuItem
                        value={item().value}
                        label={item().label}
                        data-current={item().checked ? "" : undefined}
                      >
                        <span data-composer-check="" aria-hidden="true" />
                        <span data-composer-send-text="">
                          <span data-composer-send-label="">{item().label}</span>
                          <span data-composer-send-description="">{item().description}</span>
                        </span>
                        <Show when={item().shortcut}>
                          <kbd data-composer-send-keys="">{item().shortcut}</kbd>
                        </Show>
                      </KindMenuItem>
                    </>
                  )}
                </For>
              </KindMenuContent>
            </>
          )}
        </KindMenu>
      )}
    </parts.SendMenu>
  );
}

export type ComposerControlsProps = Omit<ComponentProps<typeof parts.Controls>, "count" | "children"> & {
  children?: JSX.Element;
};

/**
 * Your controls beside Attach, like a Model Control or an Approval Mode, in one row. When the row is too narrow, the
 * ones that don't fit move, from the end, into a popover that "More controls" opens.
 */
export function ComposerControls(props: ComposerControlsProps) {
  const resolved = children(() => props.children);
  const items = () => resolved.toArray();
  const control = (item: JSX.Element, index: number) => <span data-composer-control={index}>{item}</span>;
  return (
    <parts.Controls {...omit(props, "children")} count={items().length}>
      {(state) => (
        <>
          <For each={items().slice(0, state.shown)}>{(item, index) => control(item, index())}</For>
          <Popover>
            <parts.ControlsMore>
              {(more) => (
                <PopoverTrigger
                  aria-label={more["aria-label"]}
                  data-kind-icon-button=""
                  data-composer-more=""
                />
              )}
            </parts.ControlsMore>
            <PopoverContent
              keepMounted
              side="top"
              align="end"
              sideOffset={8}
              data-kind-popup=""
              data-composer-controls-menu=""
            >
              <For each={items().slice(state.shown)}>
                {(item, index) => control(item, state.shown + index())}
              </For>
            </PopoverContent>
          </Popover>
        </>
      )}
    </parts.Controls>
  );
}
