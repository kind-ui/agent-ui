import { type AnsiSpan, type TerminalResizeState, terminalPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/solid/resizable";
import { For, omit, untrack } from "solid-js";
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
export function Terminal(props: TerminalProps) {
  const resizable = untrack(() => props.resizable);
  return (
    <TerminalRoot {...omit(props, "children")}>
      {props.children ?? (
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
                  {(state: TerminalResizeState) => (
                    <Resizable
                      orientation="vertical"
                      step={4}
                      onLayoutCommit={state.onLayoutCommit}
                      data-terminal-resize-track=""
                    >
                      <ResizablePanel
                        defaultSize={state.defaultSize}
                        minSize="2.5rem"
                        data-terminal-resize-panel=""
                      >
                        <TerminalViewport>
                          <TerminalOutput />
                        </TerminalViewport>
                      </ResizablePanel>
                      <ResizableHandle aria-label={state.label} data-terminal-resize-grip="" />
                      <ResizablePanel inert />
                    </Resizable>
                  )}
                </parts.Resize>
              ) : (
                <TerminalViewport>
                  <TerminalOutput />
                </TerminalViewport>
              )}
              <TerminalJump />
            </div>
          </TerminalContent>
        </>
      )}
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

/** The command, or the `label`, or "Run <command>?" while the approval waits, unless you pass children. */
export function TerminalTitle(props: TerminalTitleProps) {
  return (
    <parts.Title {...omit(props, "children")}>
      {props.children ??
        ((state) => state.spans.map((piece, index) => (index % 2 ? <code>{piece}</code> : piece)))}
    </parts.Title>
  );
}

export type TerminalExitProps = ComponentProps<typeof parts.Exit>;

/** "Exit N" once there's an exit code other than 0, unless you pass children. */
export function TerminalExit(props: TerminalExitProps) {
  return <parts.Exit {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Exit>;
}

export type TerminalMetaProps = ComponentProps<typeof parts.Meta>;

/** "Waiting for approval" while the approval waits, else the duration as "6 sec", unless you pass children. */
export function TerminalMeta(props: TerminalMetaProps) {
  return <parts.Meta {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Meta>;
}

export type TerminalApprovalProps = ComponentProps<typeof parts.Approval>;

/**
 * A Confirmation for the command's approval while it has one: the choices whose callbacks are set while the request
 * waits, then what was decided. Pass children to render it yourself.
 */
export function TerminalApproval(props: TerminalApprovalProps) {
  return (
    <parts.Approval {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <Confirmation
            approval={state.approval}
            label={state.label}
            onApprove={state.onApprove}
            onDeny={state.onDeny}
            onAlwaysAllow={state.onAlwaysAllow}
            reason={state.reason}
            approveLabel={state.approveLabel}
            alwaysLabel={state.alwaysLabel}
            alwaysTarget={state.alwaysTarget}
            alwaysScope={state.alwaysScope}
            alwaysDetail={state.alwaysDetail}
            risk={state.risk}
            riskText={state.riskText}
            focusFallback={state.focusFallback}
            motion={state.motion}
          />
        ))}
    </parts.Approval>
  );
}

export type TerminalCommandProps = ComponentProps<typeof parts.Command>;

/**
 * The command after its prompt, which the stylesheet draws, unless you pass children. Present only while a `label`
 * replaces the command as the title.
 */
export function TerminalCommand(props: TerminalCommandProps) {
  return (
    <parts.Command {...omit(props, "children")}>{props.children ?? ((state) => state.command)}</parts.Command>
  );
}

export type TerminalOutputStatusProps = ComponentProps<typeof parts.OutputStatus>;

export function TerminalOutputStatus(props: TerminalOutputStatusProps) {
  return (
    <parts.OutputStatus {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.OutputStatus>
  );
}

export type TerminalOutputProps = ComponentProps<typeof parts.Output>;

/** A `TerminalLine` for each line in view, keyed by its index, unless you pass children. */
export function TerminalOutput(props: TerminalOutputProps) {
  return (
    <parts.Output {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <For each={state.rows} keyed={(row) => row.index}>
            {(row) => <TerminalLine index={row().index} />}
          </For>
        ))}
    </parts.Output>
  );
}

const spanStyle = (span: AnsiSpan): JSX.CSSProperties | undefined =>
  span.fg || span.bg ? { color: span.fg, "background-color": span.bg } : undefined;

export type TerminalLineProps = ComponentProps<typeof parts.Line>;

/** One line of output, its `index`th, as styled spans, unless you pass children. */
export function TerminalLine(props: TerminalLineProps) {
  return (
    <parts.Line value={props.value ?? String(props.index)} {...omit(props, "children", "value")}>
      {props.children ??
        ((state) => (
          <For each={state.spans} keyed={false}>
            {(span) => (
              <span
                style={spanStyle(span())}
                data-bold={span().bold ? "" : undefined}
                data-dim={span().dim ? "" : undefined}
                data-italic={span().italic ? "" : undefined}
                data-underline={span().underline ? "" : undefined}
                data-strike={span().strike ? "" : undefined}
              >
                {span().text}
              </span>
            )}
          </For>
        ))}
    </parts.Line>
  );
}

export type TerminalJumpProps = ComponentProps<typeof parts.Jump>;

/** Shown while the reader has scrolled away from the end. "Jump to latest", unless you pass children. */
export function TerminalJump(props: TerminalJumpProps) {
  return (
    <parts.Jump {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Jump>
  );
}
