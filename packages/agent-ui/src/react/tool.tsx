"use client";

import { type ToolResult, toolPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, createContext, type ReactNode, useContext, useMemo } from "react";
import { toolCodeBlock as ToolCodeBlock } from "./code-block.js";
import { Confirmation, withCode } from "./confirmation.js";
import { Markdown } from "./markdown.js";

const parts = createParts(toolPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
  approval: "span",
  content: "div",
  command: "pre",
  "command-toggle": "button",
  input: "div",
  "input-copy": "button",
  output: "div",
  "output-copy": "button",
  error: "p",
  retry: "button",
});

export type ToolProps = ComponentProps<typeof parts.Root>;

/**
 * A tool call as a step: its name and status, then its input, output or error, and its approval. Any `children`
 * replace the default parts.
 */
export function Tool({ children, ...props }: ToolProps) {
  return <parts.Root {...props}>{children !== undefined ? children : DEFAULT_PARTS}</parts.Root>;
}

export const ToolTrigger = parts.Trigger;
export const ToolIcon = parts.Icon;
export const ToolContent = parts.Content;
export const ToolInputCopy = parts.InputCopy;
export const ToolOutputCopy = parts.OutputCopy;

export function ToolCommand({
  children = ({ command }) => command,
  ...props
}: ComponentProps<typeof parts.Command>) {
  return <parts.Command {...props}>{children}</parts.Command>;
}

export function ToolCommandToggle({
  children = ({ label }) => label,
  ...props
}: ComponentProps<typeof parts.CommandToggle>) {
  return <parts.CommandToggle {...props}>{children}</parts.CommandToggle>;
}

export type ToolTitleProps = ComponentProps<typeof parts.Title>;

/** The `heading`, the `label`, the call's `title` or the tool's name as words, with code as `code`, unless you pass children. */
export function ToolTitle({ children = ({ title }) => withCode(title), ...props }: ToolTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type ToolApprovalProps = ComponentProps<typeof parts.Approval>;

/**
 * A Confirmation for the call's approval while it has one: Deny, Always allow and Approve while `onDeny`,
 * `onAlwaysAllow` and `onApprove` are set and the request is open, then what was decided. Pass children to render it yourself.
 */
export function ToolApproval({
  children = (confirmation) => <Confirmation {...confirmation} />,
  ...props
}: ToolApprovalProps) {
  return <parts.Approval {...props}>{children}</parts.Approval>;
}

export type ToolInputProps = ComponentProps<typeof parts.Input>;

/**
 * The input as code, labeled "Partial" while it streams, with its copy button, unless you pass children. The code
 * block is named by the tool, like "search_docs input".
 */
export function ToolInput({
  children = ({ label, code, streaming, highlight, hasCommand }) => (
    <>
      <div data-tool-heading="">
        Input
        <span data-tool-badge="" data-kind-badge="">
          Partial
        </span>
        <ToolInputCopy />
      </div>
      {hasCommand && (
        <>
          <ToolCommand />
          <ToolCommandToggle />
        </>
      )}
      <ToolCodeBlock
        aria-label={label}
        code={code}
        language="json"
        streaming={streaming}
        {...(highlight ? { highlight } : {})}
      />
    </>
  ),
  ...props
}: ToolInputProps) {
  return <parts.Input {...props}>{children}</parts.Input>;
}

/**
 * Renders a call's result in place of its output code, like a web search's results as Sources. It's called during
 * render, so return elements rather than calling hooks.
 */
export type ToolResultRenderer = (result: ToolResult) => ReactNode;

const ToolResultContext = createContext<Readonly<Record<string, ToolResultRenderer>>>({});

export type ToolResultsProps = {
  /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
  renderers: Readonly<Record<string, ToolResultRenderer>>;
  children?: ReactNode;
};

/** Gives every Tool inside it a renderer for its result kind, beside any renderers around it. */
export function ToolResults({ renderers, children }: ToolResultsProps) {
  const outer = useContext(ToolResultContext);
  const merged = useMemo(() => ({ ...outer, ...renderers }), [outer, renderers]);
  return <ToolResultContext.Provider value={merged}>{children}</ToolResultContext.Provider>;
}

function ToolOutputBody({ result, fallback }: { result: ToolResult | undefined; fallback: ReactNode }) {
  const renderers = useContext(ToolResultContext);
  return result && Object.hasOwn(renderers, result.kind) ? renderers[result.kind]?.(result) : fallback;
}

export type ToolOutputProps = ComponentProps<typeof parts.Output>;

/**
 * The output, once there is one: through the result renderer `ToolResults` gives its kind, else text as markdown and
 * any other value as code. Labeled "Preliminary" until it's final, with its copy button, unless you pass children. The
 * code block is named by the tool, like "search_docs output".
 */
export function ToolOutput({
  children = ({ label, kind, text, preliminary, highlight, result }) => (
    <>
      <div data-tool-heading="">
        Output
        <span data-tool-badge="" data-kind-badge="">
          Preliminary
        </span>
        <ToolOutputCopy />
      </div>
      <ToolOutputBody
        result={result}
        fallback={
          kind === "markdown" ? (
            <Markdown source={text} streaming={preliminary} {...(highlight ? { highlight } : {})} />
          ) : (
            <ToolCodeBlock
              aria-label={label}
              code={text}
              language="json"
              streaming={preliminary}
              {...(highlight ? { highlight } : {})}
            />
          )
        }
      />
    </>
  ),
  ...props
}: ToolOutputProps) {
  return <parts.Output {...props}>{children}</parts.Output>;
}

export type ToolMetaProps = ComponentProps<typeof parts.Meta>;

/** How long the call took, as "N s", unless you pass children. Rendered only with `durationSeconds`. */
export function ToolMeta({ children = ({ duration }) => duration, ...props }: ToolMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type ToolErrorProps = ComponentProps<typeof parts.Error>;

/** The `error` message while the status is `error`, unless you pass children. */
export function ToolError({ children = ({ message }) => message, ...props }: ToolErrorProps) {
  return <parts.Error {...props}>{children}</parts.Error>;
}

/** Runs the failed call again: shown while the call failed and `onRetry` is set. "Retry", unless you pass children. */
export function ToolRetry({ children = "Retry", ...props }: ComponentProps<typeof parts.Retry>) {
  return <parts.Retry {...props}>{children}</parts.Retry>;
}

// Shared, so an update to the call doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <ToolTrigger>
      <ToolIcon />
      <ToolTitle />
      <ToolMeta />
    </ToolTrigger>
    <ToolContent>
      <ToolInput />
      <ToolOutput />
      <ToolError />
      <ToolRetry />
    </ToolContent>
    <ToolApproval />
  </>
);
