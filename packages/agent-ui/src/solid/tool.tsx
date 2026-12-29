import {
  codeSpans,
  TOOL_FILE_CHANGE,
  type ToolInputView,
  type ToolResult,
  toolFileChanges,
  toolPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { createContext, createMemo, For, omit, Show, useContext } from "solid-js";
import { toolCodeBlock as ToolCodeBlock } from "./code-block.js";
import { Confirmation } from "./confirmation.js";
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
export function Tool(props: ToolProps) {
  const renderers = useContext(ToolResultContext);
  const inputHidden = () =>
    props.inputHidden ?? inputRenderer(renderers(), props.resultKind ?? props.call?.name) === false;
  return (
    <parts.Root {...omit(props, "children", "inputHidden")} inputHidden={inputHidden()}>
      {props.children ?? <DefaultParts />}
    </parts.Root>
  );
}

export const ToolTrigger = parts.Trigger;
export const ToolIcon = parts.Icon;
export const ToolContent = parts.Content;
export const ToolInputCopy = parts.InputCopy;
export const ToolOutputCopy = parts.OutputCopy;
export const ToolTitleLink = parts.TitleLink;

export function ToolCommand(props: ComponentProps<typeof parts.Command>) {
  return (
    <parts.Command {...omit(props, "children")}>{props.children ?? ((state) => state.command)}</parts.Command>
  );
}

export function ToolCommandToggle(props: ComponentProps<typeof parts.CommandToggle>) {
  return (
    <parts.CommandToggle {...omit(props, "children")}>
      {props.children ?? ((state) => state.label)}
    </parts.CommandToggle>
  );
}

// Text with its backticks as `code`.
function Code(props: { text: string }) {
  return (
    <For each={codeSpans(props.text)} keyed={false}>
      {/* biome-ignore lint/complexity/noUselessFragments: Keep the dynamic text update reactive when a title changes. */}
      {(piece, index) => (index % 2 ? <code>{piece()}</code> : <>{piece()}</>)}
    </For>
  );
}

export type ToolTitleProps = ComponentProps<typeof parts.Title>;

/** The `heading`, the `label`, the call's `title` or the tool's name as words, with code as `code`, unless you pass children. */
export function ToolTitle(props: ToolTitleProps) {
  return (
    <parts.Title {...omit(props, "children")}>
      {props.children ?? ((state: { title: string }) => <Code text={state.title} />)}
    </parts.Title>
  );
}

export type ToolDetailProps = ComponentProps<typeof parts.Detail>;

/** Secondary text shown beneath the title, unless you pass children. */
export function ToolDetail(props: ToolDetailProps) {
  return (
    <parts.Detail {...omit(props, "children")}>
      {props.children ?? ((state: { text: string }) => state.text)}
    </parts.Detail>
  );
}

export type ToolApprovalProps = ComponentProps<typeof parts.Approval>;

/**
 * A Confirmation for the call's approval while it has one: Deny, Always allow and Approve while `onDeny`,
 * `onAlwaysAllow` and `onApprove` are set and the request is open, then what was decided. Pass children to render it yourself.
 */
export function ToolApproval(props: ToolApprovalProps) {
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

export type ToolInputProps = ComponentProps<typeof parts.Input>;

/**
 * The input as code, labeled "Partial" while it streams, with its copy button, unless you pass children or
 * `ToolResults` gives its kind an input renderer. The code block is named by the tool, like "search_docs input".
 */
export function ToolInput(props: ToolInputProps) {
  return (
    <parts.Input {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <ToolInputBody view={state.view}>
            <div data-tool-heading="">
              Input
              <span data-tool-badge="" data-kind-badge="">
                Partial
              </span>
              <ToolInputCopy />
            </div>
            <Show when={state.hasCommand}>
              <ToolCommand />
              <ToolCommandToggle />
            </Show>
            <ToolCodeBlock
              aria-label={state.label}
              code={state.code}
              language="json"
              streaming={state.streaming}
              highlight={state.highlight}
            />
          </ToolInputBody>
        ))}
    </parts.Input>
  );
}

/** Renders a call's result in place of its output code, like a web search's results as Sources. */
export type ToolResultRenderer = (result: ToolResult) => JSX.Element;
export type ToolResultRendererEntry = ToolResultRenderer | { render: ToolResultRenderer; chrome?: false };

type ResolvedToolResultRenderer = { render: ToolResultRenderer; chrome: boolean };

const resolveResultRenderer = (entry: ToolResultRendererEntry): ResolvedToolResultRenderer =>
  typeof entry === "function"
    ? { render: entry, chrome: true }
    : { render: entry.render, chrome: entry.chrome !== false };

/** Renders a call's input in place of its input code, like a search's query in words. */
export type ToolInputRenderer = (input: ToolInputView) => JSX.Element;

type ToolResultRenderers = Readonly<Record<string, ToolResultRendererEntry>>;
type ToolInputRenderers = Readonly<Record<string, ToolInputRenderer | false>>;
type ToolRenderers = { results: ToolResultRenderers; inputs: ToolInputRenderers };

const ToolResultContext = createContext<() => ToolRenderers>(() => ({ results: {}, inputs: {} }));

const inputRenderer = (renderers: ToolRenderers, kind: string | undefined) =>
  kind !== undefined && Object.hasOwn(renderers.inputs, kind) ? renderers.inputs[kind] : undefined;

export type ToolResultsProps = {
  /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
  renderers?: ToolResultRenderers;
  /** Input renderers by the same kind, or `false` to leave that kind's input out. */
  inputs?: ToolInputRenderers;
  children?: JSX.Element;
};

/** Gives every Tool inside it a renderer for its result and input kind, beside any renderers around it. */
export function ToolResults(props: ToolResultsProps) {
  const outer = useContext(ToolResultContext);
  const merged = createMemo(() => ({
    results: { ...outer().results, ...props.renderers },
    inputs: { ...outer().inputs, ...props.inputs },
  }));
  return <ToolResultContext value={merged}>{props.children}</ToolResultContext>;
}

function ToolInputBody(props: { view: ToolInputView | undefined; children: JSX.Element }) {
  const renderers = useContext(ToolResultContext);
  const render = createMemo(
    () => (props.view ? inputRenderer(renderers(), props.view.kind) : undefined) || undefined,
  );
  return (
    <Show when={render()} fallback={props.children}>
      {(renderer) => <>{props.view && renderer()(props.view)}</>}
    </Show>
  );
}

export type ToolFileChangesProps = {
  /** A `ToolFileChange` or a list of them. Anything else renders nothing. */
  value: unknown;
};

/**
 * Each changed file's path and line counts, with its diff under it when there is one. Tool draws a `"file-change"`
 * result this way unless `ToolResults` gives that kind a renderer.
 */
export function ToolFileChanges(props: ToolFileChangesProps) {
  const rows = createMemo(() => toolFileChanges(props.value));
  return (
    <Show when={rows()}>
      {(list) => (
        <ul data-tool-file-changes="">
          <For each={list()} keyed={false}>
            {(row) => (
              <li data-tool-file-change="">
                <bdi data-tool-file-path="">{row().path}</bdi>
                <Show when={row().added || row().removed}>
                  <span
                    data-tool-file-counts=""
                    data-added={row().added || undefined}
                    data-removed={row().removed || undefined}
                  />
                </Show>
                <Show when={row().summary}>
                  <span data-tool-file-summary="">{row().summary}</span>
                </Show>
                <Show when={row().diff}>
                  <ToolCodeBlock aria-label={row().diffLabel} code={row().diff} language="diff" />
                </Show>
              </li>
            )}
          </For>
        </ul>
      )}
    </Show>
  );
}

function ToolOutputBody(props: { result: ToolResult | undefined; children: JSX.Element }) {
  const renderers = useContext(ToolResultContext);
  const renderer = createMemo(() => {
    const entry =
      props.result && Object.hasOwn(renderers().results, props.result.kind)
        ? renderers().results[props.result.kind]
        : undefined;
    return entry && resolveResultRenderer(entry);
  });
  const fileChanges = createMemo(
    () =>
      !renderer() &&
      props.result?.kind === TOOL_FILE_CHANGE &&
      toolFileChanges(props.result.value) !== undefined,
  );
  return (
    <>
      <Show when={renderer()?.chrome !== false}>
        <div data-tool-heading="">
          Output
          <span data-tool-badge="" data-kind-badge="">
            Preliminary
          </span>
          <ToolOutputCopy />
        </div>
      </Show>
      <Show
        when={renderer()}
        fallback={
          <Show when={fileChanges()} fallback={props.children}>
            <ToolFileChanges value={props.result?.value} />
          </Show>
        }
      >
        {(entry) => <>{props.result && entry().render(props.result)}</>}
      </Show>
    </>
  );
}

export type ToolOutputProps = ComponentProps<typeof parts.Output>;

/**
 * The output, once there is one: through the result renderer `ToolResults` gives its kind, else file changes for the
 * `"file-change"` kind, else text as markdown and
 * any other value as code. Labeled "Preliminary" until it's final, with its copy button, unless you pass children.
 * The code block is named by the tool, like "search_docs output".
 */
export function ToolOutput(props: ToolOutputProps) {
  return (
    <parts.Output {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <ToolOutputBody result={state.result}>
            <Show
              when={state.kind === "markdown"}
              fallback={
                <ToolCodeBlock
                  aria-label={state.label}
                  code={state.text}
                  language="json"
                  streaming={state.preliminary}
                  highlight={state.highlight}
                />
              }
            >
              <Markdown source={state.text} streaming={state.preliminary} highlight={state.highlight} />
            </Show>
          </ToolOutputBody>
        ))}
    </parts.Output>
  );
}

export type ToolMetaProps = ComponentProps<typeof parts.Meta>;

/** How long the call took, as "N s", unless you pass children. Rendered only with `durationSeconds`. */
export function ToolMeta(props: ToolMetaProps) {
  return (
    <parts.Meta {...omit(props, "children")}>
      {props.children ?? ((state: { duration: string }) => state.duration)}
    </parts.Meta>
  );
}

export type ToolErrorProps = ComponentProps<typeof parts.Error>;

/** The `error` message while the status is `error`, unless you pass children. */
export function ToolError(props: ToolErrorProps) {
  return (
    <parts.Error {...omit(props, "children")}>
      {props.children ?? ((state: { message: string }) => state.message)}
    </parts.Error>
  );
}

export type ToolRetryProps = ComponentProps<typeof parts.Retry>;

/** Runs the failed call again: shown while the call failed and `onRetry` is set. "Retry", unless you pass children. */
export function ToolRetry(props: ToolRetryProps) {
  return <parts.Retry {...omit(props, "children")}>{props.children ?? "Retry"}</parts.Retry>;
}

function DefaultParts() {
  return (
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
}
