"use client";

import {
  type ComposerTokenKinds,
  type ComposerTriggerRow,
  type ComposerTriggerSection,
  composerPrimitive,
} from "@kind-ui/agent-ui/core";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { MenuTrigger } from "@ui-sdk/react/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { createParts } from "@ui-sdk/react/primitive";
import {
  type Token,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
} from "@ui-sdk/react/token-input";
import {
  TriggerMenuGroup,
  TriggerMenuGroupLabel,
  TriggerMenuHint,
  TriggerMenuStatus,
} from "@ui-sdk/react/trigger-menu";
import { Children, type ComponentProps, Fragment, isValidElement, type ReactNode } from "react";
import { Attachments, type AttachmentsProps } from "./attachments.js";
import { KindMenu, KindMenuContent, KindMenuItem, KindMenuSeparator } from "./internal/menu.js";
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

export type ComposerProps = Omit<ComponentProps<typeof parts.Root>, "children"> & { children?: ReactNode };

/**
 * A form whose content is a File Input drop zone: files attach by choosing, dropping, or pasting while focus is in it.
 * Name it with `aria-label`.
 */
export function Composer({ children, ...props }: ComposerProps) {
  return (
    <parts.Root {...props}>
      {({ fileInput }) => (
        <FileInput {...fileInput}>
          <FileInputDropzone>{children}</FileInputDropzone>
        </FileInput>
      )}
    </parts.Root>
  );
}

export type ComposerInputProps = ComponentProps<typeof TokenInputEditor> & {
  children?: ReactNode;
  tokenKinds?: ComposerTokenKinds<ReactNode>;
};

/**
 * The prompt, a Token Input. Props go to its editor: name it with `aria-label`. Put `ComposerTriggerMenu` inside.
 * To cancel a key, like Enter, use `onKeyDownCapture`: the Token Input handles keys before `onKeyDown` runs.
 */
export function ComposerInput({ children, tokenKinds, ...props }: ComposerInputProps) {
  const renderToken = (token: Token) => {
    const kind = tokenKinds?.[token.type];
    return (
      <TokenInputToken>
        {kind?.icon}
        {kind?.render ? kind.render(token) : token.label}
        <TokenInputTokenRemove />
      </TokenInputToken>
    );
  };
  return (
    <parts.Input>
      {({ tokenInput, hasLengthLimit }) => (
        <>
          <TokenInput {...tokenInput} renderToken={renderToken}>
            <TokenInputEditor {...props} />
            {children}
          </TokenInput>
          {hasLengthLimit && <parts.LengthAlert />}
        </>
      )}
    </parts.Input>
  );
}

const triggerItem = (item: ComposerTriggerRow, renderItem: ComposerTriggerMenuProps["renderItem"]) => (
  <KindTriggerMenuItem
    key={item.value}
    value={item.value}
    label={item.label}
    aria-label={item.label}
    title={item.description}
  >
    {renderItem ? (
      renderItem(item)
    ) : (
      <>
        <span data-composer-trigger-label="">{item.label}</span>
        {item.description ? <span data-description="">{item.description}</span> : null}
        {item.category ? <span data-composer-category="" aria-hidden="true" /> : null}
      </>
    )}
  </KindTriggerMenuItem>
);

/**
 * Suggests `mentions` after `@` and `commands` after `/` under their groups' headings; choosing one inserts a token.
 * A category lists its own items under its name, with Back.
 */
export type ComposerTriggerMenuProps = ComponentProps<typeof KindTriggerMenuContent> & {
  /** Replaces a suggestion's contents without replacing its selectable item. */
  renderItem?: (item: ComposerTriggerRow) => ReactNode;
};

export function ComposerTriggerMenu({ renderItem, ...props }: ComposerTriggerMenuProps) {
  return (
    <parts.TriggerMenu>
      {(menu) => (
        <KindTriggerMenu {...menu}>
          <TriggerMenuHint data-composer-trigger-hint="" />
          <TriggerMenuStatus data-composer-trigger-status="" />
          <KindTriggerMenuContent {...props} data-composer-trigger-popup="">
            <parts.TriggerHeading>
              {({ label }) => (
                <>
                  <parts.TriggerBack />
                  {label}
                </>
              )}
            </parts.TriggerHeading>
            <KindTriggerMenuEmpty>No matches</KindTriggerMenuEmpty>
            <KindTriggerMenuList>
              {(state) =>
                (state.items as (ComposerTriggerRow | ComposerTriggerSection)[]).map((entry) =>
                  "type" in entry ? (
                    // Group labels are unique: `group` names one section.
                    <TriggerMenuGroup key={`group:${entry.label}`}>
                      <TriggerMenuGroupLabel>{entry.label}</TriggerMenuGroupLabel>
                      {entry.items.map((item) => triggerItem(item, renderItem))}
                    </TriggerMenuGroup>
                  ) : (
                    triggerItem(entry, renderItem)
                  ),
                )
              }
            </KindTriggerMenuList>
          </KindTriggerMenuContent>
        </KindTriggerMenu>
      )}
    </parts.TriggerMenu>
  );
}

/** The draft's attachments or a list supplied by the host. */
export function ComposerAttachments({
  items,
  onRemove,
  onRetry,
  ...props
}: Omit<AttachmentsProps, "focusFallback" | "motion">) {
  return (
    <parts.Attachments items={items} onRemove={onRemove} onRetry={onRetry}>
      {(attachments) => <Attachments aria-label="Attachments" {...props} {...attachments} />}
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
export function ComposerRestored({ children, ...props }: ComponentProps<typeof parts.Restored>) {
  return (
    <parts.Restored {...props}>
      {children !== undefined ? (
        children
      ) : (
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
export function ComposerSteer({ children, ...props }: ComposerSteerProps) {
  return <parts.Steer {...props}>{children !== undefined ? children : ({ label }) => label}</parts.Steer>;
}

export type ComposerSendMenuTriggerProps = ComponentProps<typeof MenuTrigger>;

/** Opens Send's menu: UI SDK's `MenuTrigger`, a chevron unless you pass children. */
export function ComposerSendMenuTrigger({ children, ...props }: ComposerSendMenuTriggerProps) {
  return (
    <parts.SendMenuTrigger>
      {(trigger) => (
        // Hidden from agents, which use the composer's `steer`, `queue` and `stopAndSend`.
        <MenuTrigger {...trigger} data-agent-hidden="" {...props}>
          {children !== undefined ? children : <span data-composer-chevron="" aria-hidden="true" />}
        </MenuTrigger>
      )}
    </parts.SendMenuTrigger>
  );
}

export type ComposerSendMenuProps = Omit<ComponentProps<typeof parts.SendMenu>, "children"> & {
  children?: ReactNode;
};

/**
 * Send and its menu while a turn runs, shown once there's text when the composer has `onSteer`: Steer or Queue, and
 * a chevron offering Steer now, Queue for later and Stop and send, each with its keys. Put it beside `ComposerStop`.
 */
export function ComposerSendMenu({ children, ...props }: ComposerSendMenuProps) {
  return (
    <parts.SendMenu {...props}>
      {({ items, controller, open, onOpenChange, onAction }) => (
        <KindMenu controller={controller} open={open} onOpenChange={onOpenChange} onAction={onAction}>
          {children !== undefined ? (
            children
          ) : (
            <>
              <ComposerSteer />
              <ComposerSendMenuTrigger />
              <KindMenuContent align="end" side="top" sideOffset={8} data-composer-send-menu="">
                {items.map((item) => (
                  <Fragment key={item.value}>
                    {item.value === "stop-and-send" ? <KindMenuSeparator /> : null}
                    <KindMenuItem
                      value={item.value}
                      label={item.label}
                      data-current={item.checked ? "" : undefined}
                    >
                      <span data-composer-check="" aria-hidden="true" />
                      <span data-composer-send-text="">
                        <span data-composer-send-label="">{item.label}</span>
                        <span data-composer-send-description="">{item.description}</span>
                      </span>
                      {item.shortcut ? <kbd data-composer-send-keys="">{item.shortcut}</kbd> : null}
                    </KindMenuItem>
                  </Fragment>
                ))}
              </KindMenuContent>
            </>
          )}
        </KindMenu>
      )}
    </parts.SendMenu>
  );
}

// Each control on its own, through fragments.
const controlsOf = (children: ReactNode): ReactNode[] =>
  Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? controlsOf(child.props.children)
      : [child],
  );

export type ComposerControlsProps = Omit<ComponentProps<typeof parts.Controls>, "count" | "children"> & {
  children?: ReactNode;
};

/**
 * Your controls beside Attach, like a Model Control or an Approval Mode, in one row. When the row is too narrow, the
 * ones that don't fit move, from the end, into a popover that "More controls" opens.
 */
export function ComposerControls({ children, ...props }: ComposerControlsProps) {
  const items = controlsOf(children);
  const control = (item: ReactNode, index: number) => (
    <span key={index} data-composer-control={index}>
      {item}
    </span>
  );
  return (
    <parts.Controls {...props} count={items.length}>
      {({ shown }) => (
        <>
          {items.slice(0, shown).map(control)}
          <Popover>
            <parts.ControlsMore>
              {(more) => <PopoverTrigger {...more} data-kind-icon-button="" data-composer-more="" />}
            </parts.ControlsMore>
            <PopoverContent
              keepMounted
              side="top"
              align="end"
              sideOffset={8}
              data-kind-popup=""
              data-composer-controls-menu=""
            >
              {items.slice(shown).map((item, index) => control(item, shown + index))}
            </PopoverContent>
          </Popover>
        </>
      )}
    </parts.Controls>
  );
}
