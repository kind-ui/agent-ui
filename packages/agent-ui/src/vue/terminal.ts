import {
  type AnsiSpan,
  type TerminalApprovalState,
  type TerminalResizeState,
  terminalPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/vue/resizable";
import { defineComponent, h } from "vue";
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

// `$stable` tells Vue these slots never change, so a part that renders again doesn't render the parts inside it.
const stable = <A extends unknown[]>(slot: (...args: A) => unknown) => ({ default: slot, $stable: true });

// A part that fills an empty default slot from its state.
const withDefault = <Part>(part: Part, name: string, fill: (state: never) => unknown) =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(part as never, attrs, {
          ...slots,
          default: slots.default ?? (({ state }: { state: never }) => fill(state)),
        });
    },
  }) as unknown as Part;

export const TerminalTrigger = parts.Trigger;
export const TerminalIcon = parts.Icon;
export const TerminalContent = parts.Content;
export const TerminalCopy = parts.Copy;
/** Scrolls the output and follows its end. Holds a `TerminalOutput`. */
export const TerminalViewport = parts.Viewport;

/** The command, or the `label`, or "Run <command>?" while the approval waits, unless you fill the default slot. */
export const TerminalTitle = withDefault(
  parts.Title,
  "TerminalTitle",
  (state: { spans: readonly string[] }) =>
    state.spans.map((piece, index) => (index % 2 ? h("code", { key: index }, piece) : piece)),
);

/** "Exit N" once there's an exit code other than 0, unless you fill the default slot. */
export const TerminalExit = withDefault(parts.Exit, "TerminalExit", (state: { text: string }) => state.text);

/** "Waiting for approval" while the approval waits, else the duration as "6 sec", unless you fill the default slot. */
export const TerminalMeta = withDefault(parts.Meta, "TerminalMeta", (state: { text: string }) => state.text);

/**
 * A Confirmation for the command's approval while it has one: the choices whose callbacks are set while the request
 * waits, then what was decided. Fill the slot to render it yourself.
 */
// Slot state is a proxy with no keys of its own, so the Confirmation's props are read one by one.
export const TerminalApproval = withDefault(
  parts.Approval,
  "TerminalApproval",
  (state: TerminalApprovalState) =>
    h(Confirmation, {
      approval: state.approval,
      label: state.label,
      onApprove: state.onApprove,
      onDeny: state.onDeny,
      onAlwaysAllow: state.onAlwaysAllow,
      reason: state.reason,
      approveLabel: state.approveLabel,
      alwaysLabel: state.alwaysLabel,
      alwaysTarget: state.alwaysTarget,
      alwaysScope: state.alwaysScope,
      alwaysDetail: state.alwaysDetail,
      risk: state.risk,
      riskText: state.riskText,
      focusFallback: state.focusFallback,
      motion: state.motion,
    }),
);

/**
 * The command after its prompt, which the stylesheet draws, unless you fill the default slot. Present only while a
 * `label` replaces the command as the title.
 */
export const TerminalCommand = withDefault(
  parts.Command,
  "TerminalCommand",
  (state: { command: string }) => state.command,
);

export const TerminalOutputStatus = withDefault(
  parts.OutputStatus,
  "TerminalOutputStatus",
  (state: { text: string }) => state.text,
);

const spanStyle = (span: AnsiSpan) =>
  span.fg || span.bg ? { color: span.fg, backgroundColor: span.bg } : undefined;

const spans = ({ state }: { state: { spans: readonly AnsiSpan[] } }) =>
  state.spans.map((span, index) =>
    h(
      "span",
      {
        key: index,
        style: spanStyle(span),
        "data-bold": span.bold ? "" : undefined,
        "data-dim": span.dim ? "" : undefined,
        "data-italic": span.italic ? "" : undefined,
        "data-underline": span.underline ? "" : undefined,
        "data-strike": span.strike ? "" : undefined,
      },
      span.text,
    ),
  );

/**
 * One line of output, its `index`th, as styled spans, unless you fill the default slot. A line renders again only
 * when its own spans change, since Vue renders a child again only when its props do.
 */
export const TerminalLine = defineComponent({
  name: "TerminalLine",
  inheritAttrs: false,
  props: { index: { type: Number, required: true }, value: String },
  setup(props, { attrs, slots }) {
    return () =>
      h(
        parts.Line,
        { ...attrs, index: props.index, value: props.value ?? String(props.index) },
        { ...slots, default: slots.default ?? spans },
      );
  },
}) as unknown as typeof parts.Line;

/** A `TerminalLine` for each line in view, unless you fill the default slot. */
export const TerminalOutput = withDefault(
  parts.Output,
  "TerminalOutput",
  (state: { rows: readonly { index: number }[] }) =>
    state.rows.map((row) => h(TerminalLine, { key: row.index, index: row.index })),
);

/** Shown while the reader has scrolled away from the end. "Jump to latest", unless you fill the default slot. */
export const TerminalJump = withDefault(
  parts.Jump,
  "TerminalJump",
  (state: { label: string }) => state.label,
);

const viewport = () =>
  h(
    TerminalViewport,
    null,
    stable(() => h(TerminalOutput)),
  );

const defaultParts = (resizable: boolean) => [
  h(
    TerminalTrigger,
    null,
    stable(() => [h(TerminalIcon), h(TerminalTitle), h(TerminalExit), h(TerminalMeta)]),
  ),
  h(TerminalApproval),
  h(
    TerminalContent,
    null,
    stable(() =>
      h("div", { "data-terminal-screen": "", "data-kind-code": "" }, [
        h("div", { "data-terminal-header": "" }, [h(TerminalCommand), h(TerminalCopy)]),
        h(TerminalOutputStatus),
        resizable
          ? h(
              parts.Resize,
              null,
              stable(({ state }: { state: TerminalResizeState }) =>
                h(
                  Resizable,
                  {
                    orientation: "vertical",
                    step: 4,
                    onLayoutCommit: state.onLayoutCommit,
                    "data-terminal-resize-track": "",
                  },
                  stable(() => [
                    h(
                      ResizablePanel,
                      { defaultSize: state.defaultSize, minSize: "2.5rem", "data-terminal-resize-panel": "" },
                      stable(viewport),
                    ),
                    h(ResizableHandle, { "aria-label": state.label, "data-terminal-resize-grip": "" }),
                    h(ResizablePanel, { inert: true }),
                  ]),
                ),
              ),
            )
          : viewport(),
        h(TerminalJump),
      ]),
    ),
  ),
];

const TerminalRoot = withMessages(parts.Root, "TerminalRoot");

/**
 * A command and its output as a step: the command, its exit code and duration, its approval while it has one, then
 * the output with its ANSI colors, following its end while it streams. A default slot replaces the default parts.
 */
export const Terminal = defineComponent({
  name: "Terminal",
  inheritAttrs: false,
  props: { resizable: Boolean },
  setup(props, { attrs, slots }) {
    const { resizable } = props;
    const fallback = () => defaultParts(resizable);
    return () => h(TerminalRoot, { ...attrs, resizable }, { ...slots, default: slots.default ?? fallback });
  },
}) as unknown as typeof parts.Root;
