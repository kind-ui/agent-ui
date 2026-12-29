"use client";

import {
  TOOL_FILE_CHANGE,
  type ToolInputView,
  type ToolResult,
  toolFileChanges,
  toolPrimitive,
} from "@kind-ui/agent-ui/core";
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
  detail: "span",
  "title-link": "span",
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
  const { inputs } = useContext(ToolResultContext);
  const kind = props.resultKind ?? props.call?.name;
  const inputHidden =
    props.inputHidden ?? (kind !== undefined && Object.hasOwn(inputs, kind) && inputs[kind] === false);
  return (
    <parts.Root {...props} inputHidden={inputHidden}>
      {children !== undefined ? children : DEFAULT_PARTS}
    </parts.Root>
  );
}

export const ToolTrigger = parts.Trigger;
export const ToolIcon = parts.Icon;
export const ToolContent = parts.Content;
export const ToolInputCopy = parts.InputCopy;
export const ToolOutputCopy = parts.OutputCopy;
export const ToolTitleLink = parts.TitleLink;
const DEFAULT_TOOL_COMMAND_CHILDREN: ComponentProps<typeof parts.Command>["children"] = ({ command }) =>
  command;

export function ToolCommand({
  children = DEFAULT_TOOL_COMMAND_CHILDREN,
  ...props
}: ComponentProps<typeof parts.Command>) {
  return <parts.Command {...props}>{children}</parts.Command>;
}
const DEFAULT_TOOL_COMMAND_TOGGLE_CHILDREN: ComponentProps<typeof parts.CommandToggle>["children"] = ({
  label,
}) => label;

export function ToolCommandToggle({
  children = DEFAULT_TOOL_COMMAND_TOGGLE_CHILDREN,
  ...props
}: ComponentProps<typeof parts.CommandToggle>) {
  return <parts.CommandToggle {...props}>{children}</parts.CommandToggle>;
}

export type ToolTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_TOOL_TITLE_CHILDREN: ToolTitleProps["children"] = ({ title }) => withCode(title);

/** The `heading`, the `label`, the call's `title` or the tool's name as words, with code as `code`, unless you pass children. */
export function ToolTitle({ children = DEFAULT_TOOL_TITLE_CHILDREN, ...props }: ToolTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type ToolDetailProps = ComponentProps<typeof parts.Detail>;
const DEFAULT_TOOL_DETAIL_CHILDREN: ToolDetailProps["children"] = ({ text }) => text;

/** Secondary text shown beneath the title, unless you pass children. */
export function ToolDetail({ children = DEFAULT_TOOL_DETAIL_CHILDREN, ...props }: ToolDetailProps) {
  return <parts.Detail {...props}>{children}</parts.Detail>;
}

export type ToolApprovalProps = ComponentProps<typeof parts.Approval>;
const DEFAULT_TOOL_APPROVAL_CHILDREN: ToolApprovalProps["children"] = (confirmation) => (
  <Confirmation {...confirmation} />
);

/**
 * A Confirmation for the call's approval while it has one: Deny, Always allow and Approve while `onDeny`,
 * `onAlwaysAllow` and `onApprove` are set and the request is open, then what was decided. Pass children to render it yourself.
 */
export function ToolApproval({ children = DEFAULT_TOOL_APPROVAL_CHILDREN, ...props }: ToolApprovalProps) {
  return <parts.Approval {...props}>{children}</parts.Approval>;
}

export type ToolInputProps = ComponentProps<typeof parts.Input>;
const DEFAULT_TOOL_INPUT_CHILDREN: ToolInputProps["children"] = ({
  label,
  code,
  streaming,
  highlight,
  hasCommand,
  view,
}) => (
  <ToolInputBody view={view}>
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
  </ToolInputBody>
);

/**
 * The input as code, labeled "Partial" while it streams, with its copy button, unless you pass children or
 * `ToolResults` gives its kind an input renderer. The code block is named by the tool, like "search_docs input".
 */
export function ToolInput({ children = DEFAULT_TOOL_INPUT_CHILDREN, ...props }: ToolInputProps) {
  return <parts.Input {...props}>{children}</parts.Input>;
}

/**
 * Renders a call's result in place of its output code, like a web search's results as Sources. It's called during
 * render, so return elements rather than calling hooks.
 */
export type ToolResultRenderer = (result: ToolResult) => ReactNode;
export type ToolResultRendererEntry = ToolResultRenderer | { render: ToolResultRenderer; chrome?: false };

type ResolvedToolResultRenderer = { render: ToolResultRenderer; chrome: boolean };

const resolveResultRenderer = (entry: ToolResultRendererEntry): ResolvedToolResultRenderer =>
  typeof entry === "function"
    ? { render: entry, chrome: true }
    : { render: entry.render, chrome: entry.chrome !== false };

/** Renders a call's input in place of its input code, like a search's query in words. Called during render. */
export type ToolInputRenderer = (input: ToolInputView) => ReactNode;

type ToolRenderers = {
  results: Readonly<Record<string, ToolResultRendererEntry>>;
  inputs: Readonly<Record<string, ToolInputRenderer | false>>;
};

const ToolResultContext = createContext<ToolRenderers>({ results: {}, inputs: {} });

export type ToolResultsProps = {
  /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
  renderers?: Readonly<Record<string, ToolResultRendererEntry>>;
  /** Input renderers by the same kind, or `false` to leave that kind's input out. */
  inputs?: Readonly<Record<string, ToolInputRenderer | false>>;
  children?: ReactNode;
};

/** Gives every Tool inside it a renderer for its result and input kind, beside any renderers around it. */
export function ToolResults({ renderers, inputs, children }: ToolResultsProps) {
  const outer = useContext(ToolResultContext);
  const merged = useMemo(
    () => ({ results: { ...outer.results, ...renderers }, inputs: { ...outer.inputs, ...inputs } }),
    [outer, renderers, inputs],
  );
  return <ToolResultContext.Provider value={merged}>{children}</ToolResultContext.Provider>;
}

function ToolInputBody({ view, children }: { view: ToolInputView | undefined; children: ReactNode }) {
  const { inputs } = useContext(ToolResultContext);
  const render = view && Object.hasOwn(inputs, view.kind) ? inputs[view.kind] : undefined;
  return render ? render(view as ToolInputView) : children;
}

export type ToolFileChangesProps = {
  /** A `ToolFileChange` or a list of them. Anything else renders nothing. */
  value: unknown;
};

/**
 * Each changed file's path and line counts, with its diff under it when there is one. Tool draws a `"file-change"`
 * result this way unless `ToolResults` gives that kind a renderer.
 */
export function ToolFileChanges({ value }: ToolFileChangesProps) {
  const rows = toolFileChanges(value);
  if (!rows) return null;
  return (
    <ul data-tool-file-changes="">
      {rows.map((row, index) => (
        <li key={`${index}:${row.path}`} data-tool-file-change="">
          <bdi data-tool-file-path="">{row.path}</bdi>
          {(row.added || row.removed) && (
            <span
              data-tool-file-counts=""
              data-added={row.added || undefined}
              data-removed={row.removed || undefined}
            />
          )}
          {row.summary && <span data-tool-file-summary="">{row.summary}</span>}
          {row.diff && <ToolCodeBlock aria-label={row.diffLabel} code={row.diff} language="diff" />}
        </li>
      ))}
    </ul>
  );
}

function ToolOutputBody({ result, fallback }: { result: ToolResult | undefined; fallback: ReactNode }) {
  const { results } = useContext(ToolResultContext);
  const entry = result && Object.hasOwn(results, result.kind) ? results[result.kind] : undefined;
  const renderer = entry && resolveResultRenderer(entry);
  return (
    <>
      {renderer?.chrome !== false && (
        <div data-tool-heading="">
          Output
          <span data-tool-badge="" data-kind-badge="">
            Preliminary
          </span>
          <ToolOutputCopy />
        </div>
      )}
      {renderer && result ? (
        renderer.render(result)
      ) : result?.kind === TOOL_FILE_CHANGE && toolFileChanges(result.value) ? (
        <ToolFileChanges value={result.value} />
      ) : (
        fallback
      )}
    </>
  );
}

export type ToolOutputProps = ComponentProps<typeof parts.Output>;
const DEFAULT_TOOL_OUTPUT_CHILDREN: ToolOutputProps["children"] = ({
  label,
  kind,
  text,
  preliminary,
  highlight,
  result,
}) => (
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
);

/**
 * The output, once there is one: through the result renderer `ToolResults` gives its kind, else file changes for the
 * `"file-change"` kind, else text as markdown and
 * any other value as code. Labeled "Preliminary" until it's final, with its copy button, unless you pass children. The
 * code block is named by the tool, like "search_docs output".
 */
export function ToolOutput({ children = DEFAULT_TOOL_OUTPUT_CHILDREN, ...props }: ToolOutputProps) {
  return <parts.Output {...props}>{children}</parts.Output>;
}

export type ToolMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_TOOL_META_CHILDREN: ToolMetaProps["children"] = ({ duration }) => duration;

/** How long the call took, as "N s", unless you pass children. Rendered only with `durationSeconds`. */
export function ToolMeta({ children = DEFAULT_TOOL_META_CHILDREN, ...props }: ToolMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type ToolErrorProps = ComponentProps<typeof parts.Error>;
const DEFAULT_TOOL_ERROR_CHILDREN: ToolErrorProps["children"] = ({ message }) => message;

/** The `error` message while the status is `error`, unless you pass children. */
export function ToolError({ children = DEFAULT_TOOL_ERROR_CHILDREN, ...props }: ToolErrorProps) {
  return <parts.Error {...props}>{children}</parts.Error>;
}

/** Runs the failed call again: shown while the call failed and `onRetry` is set. "Retry", unless you pass children. */
export function ToolRetry({ children = "Retry", ...props }: ComponentProps<typeof parts.Retry>) {
  return <parts.Retry {...props}>{children}</parts.Retry>;
}

// Shared, so an update to the call doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <div data-tool-header="">
      <ToolTrigger>
        <ToolIcon />
        <span data-tool-title-group="">
          <ToolTitle />
          <ToolDetail />
        </span>
        <ToolMeta />
      </ToolTrigger>
      <ToolTitleLink />
    </div>
    <ToolContent>
      <ToolInput />
      <ToolOutput />
      <ToolError />
      <ToolRetry />
    </ToolContent>
    <ToolApproval />
  </>
);
