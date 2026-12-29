"use client";

import { type AnsiSpan, terminalPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/react/resizable";
import { type ComponentProps, Fragment, memo, useState } from "react";
import { Confirmation } from "./confirmation.js";
import { withMessages } from "./internal/messages.js";

const parts = createParts(terminalPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  exit: "span",
  meta: "span",
  approval: "div",
  content: "div",
  command: "div",
  copy: "button",
  resize: "div",
  "output-status": "div",
  viewport: "div",
  output: "div",
  line: "div",
  jump: "button",
});

const TerminalRoot = withMessages(parts.Root);

export type TerminalProps = ComponentProps<typeof parts.Root>;

/**
 * A command and its output as a step: the command, its exit code and duration, its approval while it has one, then
 * the output with its ANSI colors, following its end while it streams. Any `children` replace the default parts.
 */
export function Terminal({ children, ...props }: TerminalProps) {
  const [resizable] = useState(props.resizable);
  return (
    <TerminalRoot {...props}>
      {children !== undefined ? children : resizable ? RESIZABLE_PARTS : DEFAULT_PARTS}
    </TerminalRoot>
  );
}

export const TerminalTrigger = parts.Trigger;
export const TerminalIcon = parts.Icon;
export const TerminalContent = parts.Content;
export const TerminalCopy = parts.Copy;
/** Scrolls the output and follows its end. Holds a `TerminalOutput`. */
export const TerminalViewport = parts.Viewport;

export type TerminalTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_TERMINAL_TITLE_CHILDREN: TerminalTitleProps["children"] = ({ spans }) =>
  // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never move.
  spans.map((piece, index) =>
    index % 2 ? <code key={index}>{piece}</code> : <Fragment key={index}>{piece}</Fragment>,
  );

/** The command, or the `label`, or "Run <command>?" while the approval waits, unless you pass children. */
export function TerminalTitle({ children = DEFAULT_TERMINAL_TITLE_CHILDREN, ...props }: TerminalTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type TerminalExitProps = ComponentProps<typeof parts.Exit>;
const DEFAULT_TERMINAL_EXIT_CHILDREN: TerminalExitProps["children"] = ({ text }) => text;

/** "Exit N" once there's an exit code other than 0, unless you pass children. */
export function TerminalExit({ children = DEFAULT_TERMINAL_EXIT_CHILDREN, ...props }: TerminalExitProps) {
  return <parts.Exit {...props}>{children}</parts.Exit>;
}

export type TerminalMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_TERMINAL_META_CHILDREN: TerminalMetaProps["children"] = ({ text }) => text;

/** "Waiting for approval" while the approval waits, else the duration as "6 sec", unless you pass children. */
export function TerminalMeta({ children = DEFAULT_TERMINAL_META_CHILDREN, ...props }: TerminalMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type TerminalApprovalProps = ComponentProps<typeof parts.Approval>;
const DEFAULT_TERMINAL_APPROVAL_CHILDREN: TerminalApprovalProps["children"] = (confirmation) => (
  <Confirmation {...confirmation} />
);

/**
 * A Confirmation for the command's approval while it has one: the choices whose callbacks are set while the request
 * waits, then what was decided. Pass children to render it yourself.
 */
export function TerminalApproval({
  children = DEFAULT_TERMINAL_APPROVAL_CHILDREN,
  ...props
}: TerminalApprovalProps) {
  return <parts.Approval {...props}>{children}</parts.Approval>;
}

export type TerminalCommandProps = ComponentProps<typeof parts.Command>;
const DEFAULT_TERMINAL_COMMAND_CHILDREN: TerminalCommandProps["children"] = ({ command }) => command;

/**
 * The command after its prompt, which the stylesheet draws, unless you pass children. Present only while a `label`
 * replaces the command as the title.
 */
export function TerminalCommand({
  children = DEFAULT_TERMINAL_COMMAND_CHILDREN,
  ...props
}: TerminalCommandProps) {
  return <parts.Command {...props}>{children}</parts.Command>;
}

export type TerminalOutputStatusProps = ComponentProps<typeof parts.OutputStatus>;
const DEFAULT_TERMINAL_OUTPUT_STATUS_CHILDREN: TerminalOutputStatusProps["children"] = ({ text }) => text;

export function TerminalOutputStatus({
  children = DEFAULT_TERMINAL_OUTPUT_STATUS_CHILDREN,
  ...props
}: TerminalOutputStatusProps) {
  return <parts.OutputStatus {...props}>{children}</parts.OutputStatus>;
}

export type TerminalOutputProps = ComponentProps<typeof parts.Output>;
const DEFAULT_TERMINAL_OUTPUT_CHILDREN: TerminalOutputProps["children"] = ({ rows }) =>
  rows.map((row) => <TerminalLine key={row.index} index={row.index} />);

/** A `TerminalLine` for each line in view, unless you pass children. */
export function TerminalOutput({
  children = DEFAULT_TERMINAL_OUTPUT_CHILDREN,
  ...props
}: TerminalOutputProps) {
  return <parts.Output {...props}>{children}</parts.Output>;
}

const spanStyle = (span: AnsiSpan) =>
  span.fg || span.bg ? { color: span.fg, backgroundColor: span.bg } : undefined;

export type TerminalLineProps = ComponentProps<typeof parts.Line>;
const DEFAULT_TERMINAL_LINE_CHILDREN: TerminalLineProps["children"] = ({ spans }) =>
  spans.map((span, index) => (
    <span
      key={index}
      style={spanStyle(span)}
      data-bold={span.bold ? "" : undefined}
      data-dim={span.dim ? "" : undefined}
      data-italic={span.italic ? "" : undefined}
      data-underline={span.underline ? "" : undefined}
      data-strike={span.strike ? "" : undefined}
    >
      {span.text}
    </span>
  ));

/**
 * One line of output, its `index`th, as styled spans, unless you pass children. Memoized, so a line that moved or
 * didn't change isn't rendered again when the lines in view change.
 */
export const TerminalLine = memo(function TerminalLine({
  value,
  children = DEFAULT_TERMINAL_LINE_CHILDREN,
  ...props
}: TerminalLineProps) {
  return (
    <parts.Line value={value ?? String(props.index)} {...props}>
      {children}
    </parts.Line>
  );
});

export type TerminalJumpProps = ComponentProps<typeof parts.Jump>;

/** Shown while the reader has scrolled away from the end. "Jump to latest", unless you pass children. */
const DEFAULT_JUMP_CHILDREN = (state: { label: string }) => state.label;

export function TerminalJump({ children = DEFAULT_JUMP_CHILDREN, ...props }: TerminalJumpProps) {
  return <parts.Jump {...props}>{children}</parts.Jump>;
}

const DEFAULT_VIEWPORT = (
  <TerminalViewport>
    <TerminalOutput />
  </TerminalViewport>
);

// Shared, so new output doesn't render the default parts' wrappers again.
const defaultParts = (resizable: boolean) => (
  <>
    <TerminalTrigger>
      <TerminalIcon />
      <TerminalTitle />
      <TerminalExit />
      <TerminalMeta />
    </TerminalTrigger>
    <TerminalApproval />
    <TerminalContent>
      <div data-terminal-screen="" data-kind-code="">
        <div data-terminal-header="">
          <TerminalCommand />
          <TerminalCopy />
        </div>
        <TerminalOutputStatus />
        {resizable ? (
          <parts.Resize>
            {({ defaultSize, label, onLayoutCommit }) => (
              <Resizable
                orientation="vertical"
                step={4}
                onLayoutCommit={onLayoutCommit}
                data-terminal-resize-track=""
              >
                <ResizablePanel defaultSize={defaultSize} minSize="2.5rem" data-terminal-resize-panel="">
                  {DEFAULT_VIEWPORT}
                </ResizablePanel>
                <ResizableHandle aria-label={label} data-terminal-resize-grip="" />
                <ResizablePanel inert />
              </Resizable>
            )}
          </parts.Resize>
        ) : (
          DEFAULT_VIEWPORT
        )}
        <TerminalJump />
      </div>
    </TerminalContent>
  </>
);

const DEFAULT_PARTS = defaultParts(false);
const RESIZABLE_PARTS = defaultParts(true);
