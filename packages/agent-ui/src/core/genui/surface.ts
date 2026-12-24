import { type ActionDetails, animateIn, announce, css, type SlotDefinition, selects } from "@ui-sdk/core";
import {
  type CheckboxController,
  type CheckboxGroupController,
  createCheckboxController,
  createCheckboxGroupController,
} from "@ui-sdk/core/checkbox";
import { createDateInputController, type DateInputController } from "@ui-sdk/core/date-input";
import { createInputController, type InputController } from "@ui-sdk/core/input";
import { createPasswordInputController, type PasswordInputController } from "@ui-sdk/core/password-input";
import { createRadioGroupController, type RadioGroupController } from "@ui-sdk/core/radio";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createTimeInputController, type TimeInputController } from "@ui-sdk/core/time-input";
import { actionSource } from "../action-source.js";
import { hearComposed } from "../composed-events.js";
import { definePrimitive } from "../define-primitive.js";
import type { MarkdownExtension } from "../markdown/index.js";
import { cached } from "../memo.js";
import type { MotionMode } from "../motion/index.js";
import { createPendingAction } from "../pending.js";
import { basicCatalog } from "./basic-catalog.js";
import {
  type AudioPlayerBlock,
  type ButtonBlock,
  basicReaders,
  type CardBlock,
  type CheckBoxBlock,
  type ChoiceOption,
  type ChoicePickerBlock,
  type DateTimeInputBlock,
  type DividerBlock,
  type IconBlock,
  type ImageBlock,
  type ListBlock,
  type ModalBlock,
  type RowBlock,
  type SliderBlock,
  type TabsBlock,
  type TextBlock,
  type TextFieldBlock,
  type VideoBlock,
} from "./blocks.js";
import type { CatalogSpec } from "./catalog.js";
import { layoutOf, type NodeLayout } from "./layout.js";
import { Binding } from "./nodes.js";
import { type ActionMessage, Processor, type RendererError } from "./processor.js";
import { plainText } from "./text.js";
import { type BlockReader, type NodeRef, type NodeView, SurfaceTree } from "./tree.js";
import { createUrlCheck, type UrlPolicy } from "./url-policy.js";

/** A `data-a2ui` part's payload: one surface's messages so far. Each update repeats the ones before it. */
export type SurfaceData = { surfaceId?: string; messages: readonly unknown[] };

/** A button's event, for the agent: the body of A2UI's `action` message. */
export type SurfaceAction = ActionMessage["action"];

export type SurfaceOptions = {
  /** The surface's messages so far. A payload that doesn't continue the last one starts the surface over. */
  data?: SurfaceData;
  /**
   * The catalogs its components come from, compiled, read once when it mounts.
   * @default [basicCatalog]
   */
  catalogs?: readonly CatalogSpec[];
  /** Reads the props of block types beyond the basic catalog's, read once when it mounts; see `BlockReader`. */
  readers?: Readonly<Record<string, BlockReader>>;
  /**
   * Called with a button's event. Return a promise to keep every button waiting until it settles, as sending a
   * message does until its reply ends; a rejection lets the person press again. `details.source` says who pressed
   * it, like `"mouse"` or `"agent"`.
   */
  onAction?: (action: SurfaceAction, details: Pick<ActionDetails, "source">) => unknown;
  /** Called with an error the agent should hear about, like a message that failed its checks. */
  onError?: (error: RendererError["error"]) => void;
  /**
   * Which URLs it loads and opens, after A2UI's baseline, read once when it mounts.
   * @default https media and links, no embeds
   */
  urlPolicy?: UrlPolicy;
  /** Opens a URL a button's `openUrl` allowed. Opens a new tab without an opener or referrer by default. */
  openUrl?: (url: string) => void;
  /**
   * Keeps every value readable and lets nothing change or send, as for a surface in an earlier answer.
   * @default false
   */
  readOnly?: boolean;
  /**
   * Whether more of the surface is on its way: a typing indicator shows at its end.
   * @default false
   */
  streaming?: boolean;
  /**
   * Names the surface.
   * @default "Generated answer"
   */
  label?: string;
  /**
   * Whether an agent's action on the surface needs a person to confirm it, since a button sends a message.
   * @default true
   */
  agentConfirm?: boolean;
  /**
   * The level of a `#` heading in its text, from 1 to 6, one under the heading the surface sits below; each `#` more
   * is one level deeper. Read once when it mounts.
   * @default 3
   */
  headingLevel?: number;
  /**
   * `"auto"` follows the person's reduced-motion setting.
   * @default "auto"
   */
  motion?: MotionMode;
};

/** The processor and resolved tree behind a surface, kept across updates of its messages. */
class Runtime {
  processor!: Processor;
  tree: SurfaceTree | undefined;
  onAction: (message: ActionMessage) => void = () => {};
  // Until the api takes over, errors from the first messages still reach the host.
  onError: (error: RendererError["error"]) => void = (error) => this.options.onError?.(error);
  openUrl: (url: string) => void = () => {};
  private fed = 0;
  private last = "";
  private surfaceId: string | undefined;

  constructor(private readonly options: SurfaceOptions) {
    this.restart();
  }

  /**
   * Applies the messages it hasn't yet. Returns the keys whose views left, and whether the tree was replaced. A
   * message that waits for the processor's graph checks to load applies when `processor.ready` settles; call
   * `attach` then.
   */
  feed(data: SurfaceData | undefined): { replaced: boolean; removed: readonly string[] } {
    const messages = data?.messages ?? [];
    const continues =
      messages.length >= this.fed && (this.fed === 0 || JSON.stringify(messages[this.fed - 1]) === this.last);
    if (!continues) this.restart();
    this.surfaceId = data?.surfaceId;
    const apply = () => {
      for (; this.fed < messages.length; this.fed++) {
        try {
          this.processor.process(messages[this.fed]);
        } catch {
          // Reported through `onError`; a rejected message changes nothing, and the ones after it still apply.
        }
      }
    };
    let removed: readonly string[] = [];
    if (this.tree) removed = this.tree.batch(apply);
    else apply();
    if (messages.length > 0) this.last = JSON.stringify(messages[messages.length - 1]);
    return { replaced: this.attach() || !continues, removed };
  }

  /** Follows the surface the messages name, or the first one; returns whether the tree was replaced. */
  attach() {
    const id = this.surfaceId ?? this.processor.surfaces.keys().next().value;
    const surface = id === undefined ? undefined : this.processor.surfaces.get(id);
    if (surface === this.tree?.surface) return false;
    this.tree?.dispose();
    this.tree = surface && new SurfaceTree(surface, { ...basicReaders, ...this.options.readers });
    return true;
  }

  dispose() {
    this.tree?.dispose();
    for (const surface of this.processor.surfaces.values()) surface.dispose();
  }

  private restart() {
    if (this.processor) this.dispose();
    this.tree = undefined;
    this.fed = 0;
    this.processor = new Processor({
      catalogs: this.options.catalogs ?? [basicCatalog],
      urlCheck: createUrlCheck(this.options.urlPolicy),
      onAction: (message) => this.onAction(message),
      onError: (message) => this.onError(message.error),
      openUrl: (url) => this.openUrl(url),
    });
  }
}

export type SurfaceState = {
  /** The processor and resolved tree behind the surface. */
  runtime: Runtime;
  /** The node the surface renders first, once it's resolved. */
  root: NodeRef | undefined;
  /** Every resolved node's view, by its key. */
  nodes: Readonly<Record<string, NodeView>>;
  /** Where each node sits among its neighbors, by key. */
  layout: Readonly<Record<string, NodeLayout>>;
  /** Fields a person changed, which show their checks' messages. */
  touched: readonly string[];
  /** Each filterable choice's filter text, by key. */
  queries: Readonly<Record<string, string>>;
  /** What a person chose in a controlled field with no data path to write to, by key. */
  locals: Readonly<Record<string, unknown>>;
  /** The Modals whose dialogs are open, outermost first. */
  opened: readonly string[];
  /** How many times the surface started over, which drops what its blocks kept, like a chosen tab. */
  generation: number;
  /** Whether a button's call is pending. */
  pending: boolean;
  /** The pressed button, while its call is pending. */
  pressed: string | undefined;
  /** The icon glyphs, once loaded. */
  glyphs: Readonly<Record<string, string>> | undefined;
  /** The level of a `#` heading. */
  headingLevel: number;
  /** The `readOnly`, `streaming`, `label`, `agentConfirm` and `motion` options. */
  readOnly: boolean;
  streaming: boolean;
  label: string;
  agentConfirm: boolean;
  motion: MotionMode;
};

/** A field's label and checks, with the ids that tie them to its control. */
export type SurfaceField = {
  /** The visible label; may be empty. */
  label: string;
  /** The control's name: `@accessibility`'s label, else the visible one, else what the control is. */
  name: string;
  /** A text field's id, for its `<label>`; the other controls are named through `labelId`. */
  controlId: string | undefined;
  /** The visible label's id, when it names the control. */
  labelId: string | undefined;
  /** `@accessibility`'s description, for the control. */
  description: string | undefined;
  errorId: string;
  /** The messages of the checks that fail, once a person changed the field. */
  errors: string[];
  readOnly: boolean;
};

export type SurfaceTextState = TextBlock & { extensions: MarkdownExtension[] };
export type SurfaceModalState = ModalBlock & {
  /** Whether its dialog is open: a press on its trigger opens it. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The trigger's id, which names the dialog when `@accessibility` doesn't. */
  triggerId: string;
  label: string | undefined;
};
export type SurfaceButtonState = Pick<ButtonBlock, "child" | "variant">;
export type SurfaceTextFieldState = SurfaceField & {
  kind: "input" | "textarea" | "password";
  controller: InputController | PasswordInputController;
  defaultValue: string;
  placeholder: string | undefined;
  inputMode: "decimal" | undefined;
  onValueChange: (value: unknown) => void;
};
export type SurfaceCheckBoxState = SurfaceField & {
  controller: CheckboxController;
  defaultChecked: boolean;
  onCheckedChange: (checked: unknown) => void;
};
export type SurfaceChoicePickerState = SurfaceField & {
  kind: "radio" | "checkbox" | "select";
  /** The radio or checkbox group's controller; a Select is controlled by `defaultValue` and `onValueChange`. */
  controller: RadioGroupController | CheckboxGroupController | undefined;
  /** One value for radios and a Select, every chosen one for checkboxes. */
  defaultValue: string | string[] | null;
  options: ChoiceOption[];
  /** The options the filter text leaves. */
  shown: ChoiceOption[];
  chips: boolean;
  /** The filter box's controller, for a filterable picker. */
  filter: InputController | undefined;
  onValueChange: (value: unknown) => void;
  onFilterChange: (query: unknown) => void;
};
// The Slider and a Select load only where a surface has one, so they're controlled rather than given a controller
// whose code every surface would bundle.
export type SurfaceSliderState = SurfaceField & {
  value: number;
  min: number;
  max: number;
  step: number;
  onValueChange: (value: unknown) => void;
};
export type SurfaceDateTimeState = SurfaceField & {
  date: DateInputController | undefined;
  time: TimeInputController | undefined;
  defaultDate: string | null;
  defaultTime: string | null;
  /** `min` and `max`, as the Date Input and Time Input each take them. */
  dateMin: string | undefined;
  dateMax: string | undefined;
  timeMin: string | undefined;
  timeMax: string | undefined;
  onDateChange: (value: unknown) => void;
  onTimeChange: (value: unknown) => void;
};

type Control =
  | { kind: "input" | "textarea"; controller: InputController }
  | { kind: "password"; controller: PasswordInputController }
  | { kind: "checkbox"; controller: CheckboxController }
  | {
      kind: "choice";
      variant: SurfaceChoicePickerState["kind"];
      controller: RadioGroupController | CheckboxGroupController;
      filter: InputController | undefined;
    }
  | { kind: "date-time"; date: DateInputController | undefined; time: TimeInputController | undefined };

export interface SurfaceApi {
  /** Runs a button's action. Called by the button slot. */
  press: (key: string, event?: Event) => void;
  /** Writes a person's change from a field's control to its bound data. */
  change: (key: string, value: unknown, part?: "date" | "time") => void;
  /** Takes a choice picker's filter text. */
  filter: (key: string, query: unknown) => void;
  /** Opens a Modal when a press lands on its trigger. Called by the modal slot. */
  pressModal: (key: string, event: Event, el: HTMLElement) => void;
  /** Takes a Modal's dialog closing. */
  closeModal: (key: string) => void;
  /** Hands a block its props; a field gets its controller and change handlers. */
  blockState: (key: string, type: string, state: SurfaceState) => unknown;
  /** Hears a field's changes on Web Components, whose UI SDK controls fire them as composed events. */
  bindField: (el: HTMLElement, key: string) => () => void;
  /** Fades in a block whose node arrived after the surface mounted, unless a block around it is fading in. */
  enterBlock: (el: HTMLElement, key: string) => void;
  /** Loads the icon glyphs on first use. Called by the icon slot. */
  loadGlyphs: () => void;
}

type NodeProps = { value: string } & BaseSlotProps;
type Slot<Props = NodeProps, Public = Record<never, never>> = SlotDefinition<
  SurfaceState,
  SurfaceApi,
  Props,
  Public
>;
type Children = { children: NodeRef[] };

type SurfaceSlots = {
  root: Slot<BaseSlotProps, { root: NodeRef | undefined; generation: number }>;
  pending: Slot<BaseSlotProps>;
  text: Slot<NodeProps, SurfaceTextState>;
  image: Slot;
  icon: Slot;
  video: Slot;
  "audio-player": Slot;
  row: Slot<NodeProps, Children>;
  column: Slot<NodeProps, Children>;
  list: Slot<NodeProps, Children>;
  "list-item": Slot;
  card: Slot<NodeProps, CardBlock>;
  tabs: Slot<NodeProps, TabsBlock>;
  modal: Slot<NodeProps, SurfaceModalState>;
  divider: Slot;
  button: Slot<NodeProps, SurfaceButtonState>;
  "text-field": Slot<NodeProps, SurfaceTextFieldState>;
  "check-box": Slot<NodeProps, SurfaceCheckBoxState>;
  "choice-picker": Slot<NodeProps, SurfaceChoicePickerState>;
  slider: Slot<NodeProps, SurfaceSliderState>;
  "date-time-input": Slot<NodeProps, SurfaceDateTimeState>;
  block: Slot<NodeProps, { data: unknown }>;
  error: Slot<NodeProps, { label: string }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type SurfacePrimitive = ReturnType<
  typeof definePrimitive<SurfaceOptions, SurfaceState, SurfaceApi, SurfaceSlots>
>;

/** Over this many options, a single choice is a Select rather than radios. */
const SELECT_OVER = 7;
const FIELD_NAMES: Record<string, string> = {
  TextField: "Text",
  CheckBox: "Check box",
  ChoicePicker: "Options",
  Slider: "Value",
  DateTimeInput: "Date and time",
};
const NO_STATE = {};
const NO_ROOT = { root: undefined, generation: 0 };
const ERROR_STATE = { label: "This part couldn't be shown." };
const SVG_PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/;

let glyphs: Promise<Record<string, string>> | undefined;

const viewOf = (state: SurfaceState, key: string) =>
  Object.hasOwn(state.nodes, key) ? state.nodes[key] : undefined;
const fieldValue = (state: SurfaceState, view: NodeView) =>
  Object.hasOwn(state.locals, view.key) ? state.locals[view.key] : (view.data as { value: unknown }).value;
const dataOf = <Data>(state: SurfaceState, key: string) => viewOf(state, key)?.data as Data | undefined;
const isBlock =
  (type: string) =>
  (state: SurfaceState, { key }: { key: string }) => {
    const view = viewOf(state, key);
    return view?.type === type && view.error === undefined;
  };
const partId = (id: string, key: string, part: string) => `${id}-${part}-${encodeURIComponent(key)}`;

type Reads = Parameters<typeof selects<SurfaceState, SurfaceApi, NodeProps>>[0];

const nodeReads: Reads = {
  nodes: ({ key }) => [key],
  layout: ({ key }) => [key],
  touched: ({ key }) => [key],
  queries: ({ key }) => [key],
  locals: ({ key }) => [key],
  opened: ({ key }) => [key],
  pressed: [],
  root: [],
  streaming: [],
  label: [],
  agentConfirm: [],
  generation: [],
};
const ownNode = selects<SurfaceState, SurfaceApi, NodeProps>({ ...nodeReads, glyphs: [] });
const ownIcon = selects<SurfaceState, SurfaceApi, NodeProps>(nodeReads);
const ownButton = selects<SurfaceState, SurfaceApi, NodeProps>({
  ...nodeReads,
  pressed: ({ key }) => [key],
  glyphs: [],
});
const outsideNodes = selects<SurfaceState, SurfaceApi, BaseSlotProps>({
  nodes: [],
  layout: [],
  touched: [],
  queries: [],
  locals: [],
  opened: [],
  pressed: [],
  glyphs: [],
});

const rootStates = new WeakMap<NodeRef, { root: NodeRef; generation: number }>();
const rootState = ({ root, generation }: SurfaceState) => {
  if (!root) return NO_ROOT;
  const last = rootStates.get(root);
  if (last?.generation === generation) return last;
  const built = { root, generation };
  rootStates.set(root, built);
  return built;
};
const textStates = new WeakMap<NodeView, SurfaceTextState>();
const blockStates = new WeakMap<NodeView, { data: unknown }>();
const buttonStates = new WeakMap<NodeView, SurfaceButtonState>();

// What every block's element carries: its place in the layout, and `@accessibility`; a container with a label becomes
// a group, as A2UI's own blocks do.
function common(
  state: SurfaceState,
  key: string,
  container = false,
  style: Record<string, string | undefined> = {},
) {
  const view = viewOf(state, key);
  const a11y = view?.accessibility;
  const layout = Object.hasOwn(state.layout, key) ? state.layout[key] : undefined;
  return {
    ...layout?.attrs,
    "aria-label": container ? a11y?.label : undefined,
    "aria-description": a11y?.description,
    "aria-live": a11y?.live,
    "aria-hidden": a11y?.hidden ? "true" : undefined,
    inert: a11y?.hidden ? "" : undefined,
    style:
      css({
        "--kind-genui-weight": view?.weight === undefined ? undefined : String(view.weight),
        "--kind-genui-columns": layout?.columns,
        ...style,
      }) || undefined,
  };
}

const flex = (data: RowBlock | undefined) => ({ "data-justify": data?.justify, "data-align": data?.align });

// Icons are CSS masks, as the status mark's glyphs are, so one rule draws them in every layer.
const strokeGlyph = (elements: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${elements}</svg>`,
  )}")`;
const pathGlyph = (path: string) =>
  SVG_PATH.test(path)
    ? `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${path}"/></svg>`,
      )}")`
    : undefined;

const sameValue = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((each, index) => each === b[index])
    : Object.is(a ?? null, b ?? null);

const dateOf = (value: string) => /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0] ?? null;
const timeOf = (value: string) => /(?:^|T)(\d{2}:\d{2})/.exec(value)?.[1] ?? null;

// A button that holds only an icon is named by the icon, as "skipNext" reads "Skip next".
const iconName = (state: SurfaceState, child: NodeRef | null | undefined) => {
  const name =
    child?.type === "Icon" ? (viewOf(state, child.key)?.data as IconBlock | undefined)?.name : undefined;
  return name
    ?.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
    .replace(/^./, (first) => first.toUpperCase());
};

const isModalTrigger = (state: SurfaceState, key: string) =>
  Object.values(state.nodes).some(
    (view) => view.type === "Modal" && (view.data as ModalBlock | undefined)?.trigger?.key === key,
  );

export const surfacePrimitive: SurfacePrimitive = definePrimitive<
  SurfaceOptions,
  SurfaceState,
  SurfaceApi,
  SurfaceSlots
>({
  name: "kind-surface",
  options: {
    data: "value",
    catalogs: "value",
    readers: "value",
    onAction: "action",
    onError: "callback",
    urlPolicy: "value",
    openUrl: "value",
    readOnly: "boolean",
    streaming: "boolean",
    label: "string",
    agentConfirm: "boolean",
    headingLevel: "number",
    motion: "string",
  },
  state: (options) => {
    const runtime = new Runtime(options);
    runtime.feed(options.data);
    return {
      runtime,
      root: runtime.tree?.root,
      nodes: runtime.tree?.nodes ?? {},
      layout: runtime.tree ? layoutOf(runtime.tree, {}, !options.streaming) : {},
      headingLevel: Math.min(Math.max(Math.round(options.headingLevel ?? 3), 1), 6),
      touched: [],
      queries: {},
      locals: {},
      opened: [],
      generation: 0,
      pending: false,
      pressed: undefined,
      glyphs: undefined,
      readOnly: options.readOnly ?? false,
      streaming: options.streaming ?? false,
      label: options.label ?? "Generated answer",
      agentConfirm: options.agentConfirm ?? true,
      motion: options.motion ?? "auto",
    };
  },
  sync: (options) => ({
    readOnly: options.readOnly ?? false,
    streaming: options.streaming ?? false,
    label: options.label ?? "Generated answer",
    agentConfirm: options.agentConfirm ?? true,
    motion: options.motion ?? "auto",
  }),
  api: (context) => {
    const { store } = context;
    const { runtime, headingLevel } = store.get();
    const extensions = [plainText(headingLevel)];
    const controls = new Map<string, Control>();
    const handlers = new Map<
      string,
      Record<"value" | "date" | "time" | "filter", (value: unknown) => void>
    >();
    const fieldStates = new WeakMap<NodeView, Map<string, unknown>>();
    // A date and time's half entered before the other, kept while the value is still the one it was entered over.
    const drafts = new Map<string, { at: string; date: string | null; time: string | null }>();
    const dateTimeOf = (key: string, at: string) => {
      const draft = drafts.get(key);
      if (draft?.at === at) return draft;
      // A draft covers only the value it was entered over; any other value replaces it.
      drafts.delete(key);
      return { at, date: dateOf(at), time: timeOf(at) };
    };
    const pending = createPendingAction(context, { state: "pending" });
    const entering = new Set<Element>();
    // Nodes that arrived after the surface mounted, which fade in once; a block that only loaded late doesn't.
    const arrived = new Set<string>();
    let source: ActionDetails["source"] = "programmatic";
    let destroyed = false;

    // Writes each field's value into its control, unless the control shows it already or isn't attached yet.
    // A controller's `setValue` reports through `onValueChange` as typing does, which `change` ignores meanwhile.
    let syncing = false;
    const syncControls = () => {
      syncing = true;
      try {
        syncEach();
      } finally {
        syncing = false;
      }
    };
    const syncEach = () => {
      const state = store.get();
      for (const [key, control] of controls) {
        const view = viewOf(state, key);
        if (view?.data === undefined || view.error !== undefined) continue;
        const value = fieldValue(state, view);
        switch (control.kind) {
          case "input":
          case "textarea":
          case "password": {
            const shown = control.controller.getValue();
            if (shown !== undefined && shown !== value) control.controller.setValue(value as string);
            break;
          }
          case "checkbox": {
            const shown = control.controller.getChecked();
            if (shown !== undefined && shown !== value) control.controller.setChecked(value as boolean);
            break;
          }
          case "choice": {
            const chosen = value as string[];
            const next = control.variant === "checkbox" ? chosen : (chosen[0] ?? null);
            const choices = control.controller as { getValue(): unknown; setValue(value: unknown): boolean };
            const shown = choices.getValue();
            if (shown !== undefined && !sameValue(shown, next)) choices.setValue(next);
            break;
          }
          case "date-time": {
            const parts = dateTimeOf(key, value as string);
            const date = control.date?.getValue();
            if (date !== undefined && date !== parts.date) control.date?.setValue(parts.date);
            const time = control.time?.getValue();
            if (time !== undefined && time !== parts.time) control.time?.setValue(parts.time);
            break;
          }
        }
      }
    };

    const publish = (removed: readonly string[]) => {
      for (const key of removed) {
        controls.delete(key);
        handlers.delete(key);
        drafts.delete(key);
        arrived.delete(key);
      }
      const { nodes: before, layout } = store.get();
      const { tree } = runtime;
      const nodes = tree?.nodes ?? {};
      if (nodes !== before) for (const key in nodes) if (!Object.hasOwn(before, key)) arrived.add(key);
      store.set({
        root: tree?.root,
        nodes,
        layout: tree ? layoutOf(tree, layout, !context.options().streaming) : {},
      });
      syncControls();
    };
    const follow = () => {
      if (runtime.tree) runtime.tree.onChange = publish;
    };
    follow();

    runtime.onAction = (message) => {
      void pending
        .run(() => context.options().onAction?.(message.action, { source }))
        ?.then((outcome) => {
          if (outcome === "stale") return;
          store.set({ pressed: undefined });
          if (outcome === "failed") announce("Not sent. Try again.", { priority: "polite" });
        });
    };
    runtime.onError = (error) => context.options().onError?.(error);
    runtime.openUrl = (url) => {
      const open = context.options().openUrl;
      if (open) open(url);
      else window.open(url, "_blank", "noopener,noreferrer");
    };

    // A surface started over keeps none of the last one's input, though its keys may repeat.
    const replace = () => {
      controls.clear();
      handlers.clear();
      drafts.clear();
      follow();
      pending.release();
      const { generation } = store.get();
      store.set({
        touched: [],
        queries: {},
        locals: {},
        opened: [],
        pressed: undefined,
        generation: generation + 1,
      });
    };
    // Messages that waited for the graph checks apply once they load.
    const settle = () =>
      void runtime.processor.ready.then(() => {
        if (destroyed) return;
        if (runtime.attach()) replace();
        publish([]);
      });
    settle();

    let { data, readOnly = false, streaming = false } = context.options();
    context.onOptions((options) => {
      if (options.data !== data) {
        data = options.data;
        const { replaced, removed } = runtime.feed(data);
        if (replaced) replace();
        publish(removed);
        settle();
      }
      if ((options.streaming ?? false) !== streaming) {
        // The surface's primary button is chosen once every button has arrived.
        streaming = options.streaming ?? false;
        publish([]);
      }
      if ((options.readOnly ?? false) !== readOnly) {
        readOnly = options.readOnly ?? false;
        // A surface that turns read-only has its answer: a press waiting on it is done.
        pending.release();
        store.set({ pressed: undefined });
      }
    });

    const nodeOf = (key: string) => runtime.tree?.node(key);

    const write = (key: string, value: unknown) => {
      const state = store.get();
      const binding = nodeOf(key)?.props.value;
      if (state.readOnly || !(binding instanceof Binding)) return;
      const current = Object.hasOwn(state.locals, key) ? state.locals[key] : binding.value;
      if (sameValue(current, value)) return;
      if (!state.touched.includes(key)) store.set({ touched: [...state.touched, key] });
      // A literal value has no path to write to: the field keeps the person's choice itself.
      if (!binding.set) return store.set({ locals: { ...state.locals, [key]: value } });
      const tree = runtime.tree;
      if (tree) publish(tree.batch(() => binding.set?.(value)));
    };

    const controlOf = <Kind extends Control["kind"]>(
      key: string,
      kind: Kind,
      create: () => Extract<Control, { kind: Kind }>,
      fits: (control: Extract<Control, { kind: Kind }>) => boolean = () => true,
    ) => {
      const current = controls.get(key);
      if (current?.kind === kind && fits(current as Extract<Control, { kind: Kind }>))
        return current as Extract<Control, { kind: Kind }>;
      const control = create();
      controls.set(key, control);
      return control;
    };

    const handlersOf = (key: string) => {
      let each = handlers.get(key);
      if (!each) {
        each = {
          value: (value) => api.change(key, value),
          date: (value) => api.change(key, value, "date"),
          time: (value) => api.change(key, value, "time"),
          filter: (query) => api.filter(key, query),
        };
        handlers.set(key, each);
      }
      return each;
    };

    const modalStates = new WeakMap<NodeView, Map<boolean, SurfaceModalState>>();
    const modalState = (view: NodeView, open: boolean) => {
      const built: SurfaceModalState = {
        ...(view.data as ModalBlock),
        open,
        onOpenChange: (next) => {
          if (!next) api.closeModal(view.key);
        },
        triggerId: partId(context.id, view.key, "trigger"),
        label: view.accessibility.label,
      };
      cached(modalStates, view, () => new Map<boolean, SurfaceModalState>()).set(open, built);
      return built;
    };

    const fieldState = <Data extends { label: string; errors: string[] }, Public>(
      view: NodeView,
      state: SurfaceState,
      build: (data: Data, field: SurfaceField) => Public,
    ): Public => {
      const touched = state.touched.includes(view.key);
      const query = Object.hasOwn(state.queries, view.key) ? state.queries[view.key] : "";
      const local = Object.hasOwn(state.locals, view.key) ? JSON.stringify(state.locals[view.key]) : "";
      const memoKey = `${state.readOnly}:${touched}:${query}:${local}`;
      const built = cached(fieldStates, view, () => new Map<string, unknown>());
      if (built.has(memoKey)) return built.get(memoKey) as Public;
      const data = view.data as Data;
      const value = build(data, {
        label: data.label,
        name: view.accessibility.label || data.label || (FIELD_NAMES[view.type] ?? "Value"),
        controlId: view.type === "TextField" ? partId(context.id, view.key, "control") : undefined,
        labelId: data.label && !view.accessibility.label ? partId(context.id, view.key, "label") : undefined,
        description: view.accessibility.description,
        errorId: partId(context.id, view.key, "error"),
        errors: touched ? data.errors : [],
        readOnly: state.readOnly,
      });
      built.set(memoKey, value);
      return value;
    };

    const api: SurfaceApi = {
      press: (key, event) => {
        const state = store.get();
        const data = viewOf(state, key)?.data as ButtonBlock | undefined;
        if (!data?.hasAction || !data.valid || state.readOnly || state.pending) return;
        // A Modal's trigger only opens its dialog, so opening it doesn't send a message and end the answer.
        if (isModalTrigger(state, key)) return;
        const action = nodeOf(key)?.props.action;
        const tree = runtime.tree;
        if (typeof action !== "function" || !tree) return;
        source = actionSource(event, "item-press");
        store.set({ pressed: key });
        publish(tree.batch(() => action()));
        if (!store.get().pending) store.set({ pressed: undefined });
      },
      change: (key, value, part) => {
        if (syncing) return;
        const view = viewOf(store.get(), key);
        switch (view?.type) {
          case "TextField":
            return write(key, typeof value === "string" ? value : "");
          case "CheckBox":
            return write(key, value === true);
          case "Slider":
            return Number.isFinite(value) ? write(key, value) : undefined;
          case "ChoicePicker":
            return write(
              key,
              Array.isArray(value) ? value : value === null || value === undefined ? [] : [String(value)],
            );
          case "DateTimeInput": {
            const { date, time } = view.data as DateTimeInputBlock;
            const before = dateTimeOf(key, fieldValue(store.get(), view) as string);
            const entered = value as string | null;
            const parts = part === "date" ? { ...before, date: entered } : { ...before, time: entered };
            if (!(date && time)) return write(key, (date ? parts.date : parts.time) ?? "");
            const next = parts.date && parts.time ? `${parts.date}T${parts.time}:00` : "";
            if (next) drafts.delete(key);
            else drafts.set(key, { ...parts, at: next });
            return write(key, next);
          }
        }
      },
      filter: (key, query) => {
        const text = typeof query === "string" ? query : "";
        const { queries } = store.get();
        if ((Object.hasOwn(queries, key) ? queries[key] : "") !== text)
          store.set({ queries: { ...queries, [key]: text } });
      },
      closeModal: (key) => {
        // Closing a Modal closes the Modals opened inside it.
        const { opened } = store.get();
        const at = opened.indexOf(key);
        if (at !== -1) store.set({ opened: opened.slice(0, at) });
      },
      pressModal: (key, event, el) => {
        const trigger = (event.target as Element).closest("[data-genui-trigger]");
        if (trigger?.closest("[data-slot=kind-surface-modal]") !== el) return;
        const { opened } = store.get();
        if (!opened.includes(key)) store.set({ opened: [...opened, key] });
      },
      blockState: (key, type, state) => {
        const view = viewOf(state, key);
        if (!view || view.error !== undefined) return NO_STATE;
        switch (type) {
          case "Text":
            return cached(textStates, view, () => ({ ...(view.data as TextBlock), extensions }));
          case "Button":
            return cached(buttonStates, view, () => {
              const { child, variant } = view.data as ButtonBlock;
              return { child, variant };
            });
          case "Tabs":
            return view.data;
          case "Modal":
            return (
              cached(modalStates, view, () => new Map<boolean, SurfaceModalState>()).get(
                state.opened.includes(key),
              ) ?? modalState(view, state.opened.includes(key))
            );
          case "TextField":
            return fieldState<TextFieldBlock, SurfaceTextFieldState>(view, state, (data, field) => {
              const kind =
                data.variant === "longText" ? "textarea" : data.variant === "obscured" ? "password" : "input";
              const controller =
                kind === "password"
                  ? controlOf(key, "password", () => ({ kind, controller: createPasswordInputController() }))
                      .controller
                  : controlOf(key, kind, () => ({ kind, controller: createInputController() })).controller;
              return {
                ...field,
                kind,
                controller,
                defaultValue: fieldValue(state, view) as string,
                placeholder: data.placeholder,
                inputMode: data.variant === "number" ? "decimal" : undefined,
                onValueChange: handlersOf(key).value,
              };
            });
          case "CheckBox":
            return fieldState<CheckBoxBlock, SurfaceCheckBoxState>(view, state, (data, field) => ({
              ...field,
              controller: controlOf(key, "checkbox", () => ({
                kind: "checkbox",
                controller: createCheckboxController(),
              })).controller,
              defaultChecked: fieldValue(state, view) as boolean,
              onCheckedChange: handlersOf(key).value,
            }));
          case "ChoicePicker":
            return fieldState<ChoicePickerBlock, SurfaceChoicePickerState>(view, state, (data, field) => {
              const variant: SurfaceChoicePickerState["kind"] = data.multiple
                ? "checkbox"
                : data.options.length > SELECT_OVER && !data.chips && !data.filterable
                  ? "select"
                  : "radio";
              const control =
                variant === "select"
                  ? undefined
                  : controlOf(
                      key,
                      "choice",
                      () => ({
                        kind: "choice",
                        variant,
                        controller:
                          variant === "checkbox"
                            ? createCheckboxGroupController()
                            : createRadioGroupController<string>(),
                        filter: data.filterable ? createInputController() : undefined,
                      }),
                      (current) =>
                        current.variant === variant && (current.filter !== undefined) === data.filterable,
                    );
              const value = fieldValue(state, view) as string[];
              const query = (Object.hasOwn(state.queries, key) ? (state.queries[key] ?? "") : "")
                .trim()
                .toLocaleLowerCase();
              return {
                ...field,
                kind: variant,
                controller: control?.controller,
                defaultValue: variant === "checkbox" ? value : (value[0] ?? null),
                options: data.options,
                shown: query
                  ? data.options.filter((option) => option.label.toLocaleLowerCase().includes(query))
                  : data.options,
                chips: data.chips,
                filter: control?.filter,
                onValueChange: handlersOf(key).value,
                onFilterChange: handlersOf(key).filter,
              };
            });
          case "Slider":
            return fieldState<SliderBlock, SurfaceSliderState>(view, state, (data, field) => ({
              ...field,
              value: fieldValue(state, view) as number,
              min: data.min,
              max: data.max,
              step: data.step,
              onValueChange: handlersOf(key).value,
            }));
          case "DateTimeInput":
            return fieldState<DateTimeInputBlock, SurfaceDateTimeState>(view, state, (data, field) => {
              const control = controlOf(
                key,
                "date-time",
                () => ({
                  kind: "date-time",
                  date: data.date ? createDateInputController() : undefined,
                  time: data.time ? createTimeInputController() : undefined,
                }),
                (current) =>
                  (current.date !== undefined) === data.date && (current.time !== undefined) === data.time,
              );
              const parts = dateTimeOf(key, fieldValue(state, view) as string);
              return {
                ...field,
                date: control.date,
                time: control.time,
                defaultDate: parts.date,
                defaultTime: parts.time,
                dateMin: (data.min && dateOf(data.min)) ?? undefined,
                dateMax: (data.max && dateOf(data.max)) ?? undefined,
                timeMin: (data.min && timeOf(data.min)) ?? undefined,
                timeMax: (data.max && timeOf(data.max)) ?? undefined,
                onDateChange: handlersOf(key).date,
                onTimeChange: handlersOf(key).time,
              };
            });
          default:
            return cached(blockStates, view, () => ({ data: view.data }));
        }
      },
      bindField: (el, key) =>
        hearComposed(el, {
          valuechange: (detail, event) => {
            const target = event.target as Element;
            const value = (detail as { value?: unknown }).value;
            if (target.querySelector("[data-genui-filter]")) return api.filter(key, value);
            api.change(key, value, target.localName === "ui-time-input" ? "time" : "date");
          },
          checkedchange: (detail) => api.change(key, (detail as { value?: unknown }).value),
        }),
      enterBlock: (el, key) => {
        if (!arrived.delete(key)) return;
        for (let node = el.parentElement; node; node = node.parentElement) if (entering.has(node)) return;
        entering.add(el);
        requestAnimationFrame(() => entering.delete(el));
        // CSS on `data-starting-style` (genui.css), not the motion helper, which would double the surface's bundle.
        animateIn(el);
      },
      loadGlyphs: () => {
        if (store.get().glyphs) return;
        glyphs ??= import("./icons.js").then((module) => module.icons);
        glyphs.then(
          (loaded) => destroyed || store.set({ glyphs: loaded }),
          // A chunk that failed to load is asked for again by the next icon.
          () => (glyphs = undefined),
        );
      },
    };
    context.onDestroy(() => {
      destroyed = true;
      runtime.dispose();
    });
    return api;
  },
  slots: (slot) => {
    const container = <Public extends object>(
      type: string,
      more: (data: Public | undefined) => Record<string, string | undefined> = () => ({}),
    ) =>
      slot<NodeProps, Public>({
        role: (state, { key }) => (viewOf(state, key)?.accessibility.label ? "group" : undefined),
        roles: ["group"],
        props: { value: "string" },
        selects: ownNode,
        present: isBlock(type),
        state: (state, { key }) => dataOf<Public>(state, key) as Public,
        attrs: (state, { key }) => ({
          ...common(state, key, true),
          ...more(dataOf<Public>(state, key)),
        }),
        bind: (el, { key, api }) => api.enterBlock(el, key),
      });

    const field = <Public extends object>(type: string) =>
      slot<NodeProps, Public>({
        props: { value: "string" },
        selects: ownNode,
        present: isBlock(type),
        state: (state, { key, api }) => api.blockState(key, type, state) as Public,
        attrs: (state, { key }) => {
          const view = viewOf(state, key);
          const invalid =
            state.touched.includes(key) && (view?.data as { valid?: boolean } | undefined)?.valid === false;
          return {
            ...common(state, key),
            // The control carries the field's description, with its name.
            "aria-description": undefined,
            "data-invalid": invalid ? "" : undefined,
            "data-display": (view?.data as { chips?: boolean } | undefined)?.chips ? "chips" : undefined,
          };
        },
        bind: (el, { key, api }) => {
          api.enterBlock(el, key);
          return api.bindField(el, key);
        },
      });

    return {
      root: slot<BaseSlotProps, { root: NodeRef | undefined; generation: number }>({
        role: "group",
        selects: outsideNodes,
        state: rootState,
        attrs: (state) => ({
          "aria-label": state.label,
          "aria-busy": state.streaming ? "true" : undefined,
          "data-streaming": state.streaming ? "" : undefined,
          "data-read-only": state.readOnly ? "" : undefined,
          "data-heading-level": String(state.headingLevel),
          "data-motion": state.motion,
          // An agent's press sends a message as the person, so it needs the person unless the host says otherwise.
          "data-agent-confirm":
            state.agentConfirm && !state.readOnly ? "Sends your input to the agent" : undefined,
        }),
      }),
      pending: slot({ selects: outsideNodes, present: (state) => state.streaming }),
      text: slot<NodeProps, SurfaceTextState>({
        role: (state, { key }) => (viewOf(state, key)?.accessibility.label ? "group" : undefined),
        roles: ["group"],
        props: { value: "string" },
        selects: ownNode,
        present: isBlock("Text"),
        state: (state, { key, api }) => api.blockState(key, "Text", state) as SurfaceTextState,
        attrs: (state, { key }) => ({
          ...common(state, key, true),
          "data-variant": dataOf<TextBlock>(state, key)?.variant,
        }),
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      image: slot({
        props: { value: "string" },
        selects: ownNode,
        present: (state, part) =>
          isBlock("Image")(state, part) && dataOf<ImageBlock>(state, part.key)?.url !== undefined,
        attrs: (state, { key }) => {
          const view = viewOf(state, key);
          const data = view?.data as ImageBlock | undefined;
          return {
            ...common(state, key),
            src: data?.url,
            alt: view?.accessibility.label ?? data?.description ?? "",
            referrerPolicy: "no-referrer",
            loading: "lazy",
            decoding: "async",
            "data-fit": data?.fit,
            "data-variant": data?.variant,
          };
        },
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      icon: slot({
        role: (state, { key }) => (viewOf(state, key)?.accessibility.label ? "img" : undefined),
        roles: ["img"],
        props: { value: "string" },
        selects: ownIcon,
        present: isBlock("Icon"),
        attrs: (state, { key }) => {
          const view = viewOf(state, key);
          const data = view?.data as IconBlock | undefined;
          const glyph =
            data?.svgPath !== undefined
              ? pathGlyph(data.svgPath)
              : data?.name !== undefined && state.glyphs && Object.hasOwn(state.glyphs, data.name)
                ? strokeGlyph(state.glyphs[data.name] as string)
                : undefined;
          return {
            ...common(state, key, true, { "--kind-genui-icon": glyph }),
            "aria-hidden": view?.accessibility.label && !view.accessibility.hidden ? undefined : "true",
            "data-name": data?.name,
            "data-filled": data?.svgPath === undefined ? undefined : "",
          };
        },
        bind: (el, { key, api }) => {
          api.loadGlyphs();
          api.enterBlock(el, key);
        },
      }),
      video: slot({
        props: { value: "string" },
        selects: ownNode,
        present: (state, part) =>
          isBlock("Video")(state, part) && dataOf<VideoBlock>(state, part.key)?.url !== undefined,
        attrs: (state, { key }) => {
          const view = viewOf(state, key);
          const data = view?.data as VideoBlock | undefined;
          return {
            ...common(state, key, true),
            src: data?.url,
            poster: data?.posterUrl,
            controls: "controls",
            preload: "metadata",
          };
        },
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      "audio-player": slot({
        props: { value: "string" },
        selects: ownNode,
        present: (state, part) =>
          isBlock("AudioPlayer")(state, part) && dataOf<AudioPlayerBlock>(state, part.key)?.url !== undefined,
        attrs: (state, { key }) => {
          const view = viewOf(state, key);
          const data = view?.data as AudioPlayerBlock | undefined;
          return {
            ...common(state, key),
            "aria-label": view?.accessibility.label ?? data?.description,
            src: data?.url,
            controls: "controls",
            preload: "metadata",
          };
        },
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      row: container<RowBlock>("Row", flex),
      column: container<RowBlock>("Column", flex),
      list: slot<NodeProps, Children>({
        role: "list",
        props: { value: "string" },
        selects: ownNode,
        present: isBlock("List"),
        state: (state, { key }) => dataOf<ListBlock>(state, key) as ListBlock,
        attrs: (state, { key }) => {
          const data = dataOf<ListBlock>(state, key);
          return {
            ...common(state, key, true),
            "data-direction": data?.direction,
            "data-align": data?.align,
          };
        },
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      "list-item": slot({ role: "listitem", props: { value: "string" }, selects: ownNode }),
      card: container<CardBlock>("Card"),
      tabs: slot<NodeProps, TabsBlock>({
        props: { value: "string" },
        selects: ownNode,
        present: isBlock("Tabs"),
        state: (state, { key, api }) => api.blockState(key, "Tabs", state) as TabsBlock,
        attrs: (state, { key }) => common(state, key),
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      modal: slot<NodeProps, SurfaceModalState>({
        props: { value: "string" },
        selects: ownNode,
        present: isBlock("Modal"),
        state: (state, { key, api }) => api.blockState(key, "Modal", state) as SurfaceModalState,
        attrs: (state, { key }) => common(state, key),
        on: { click: (event, { key, el, api }) => el && api.pressModal(key, event, el) },
        bind: (el, { key, api }) => {
          api.enterBlock(el, key);
          // Web reports the dialog's close only as a composed event; React's gets `onOpenChange`. A Select in the
          // dialog fires its own `openchange`, which isn't the dialog closing.
          return hearComposed(el, {
            openchange: (detail, event) => {
              if ((event.target as Element).localName !== "ui-dialog") return;
              if ((detail as { value?: unknown }).value === false) api.closeModal(key);
            },
          });
        },
      }),
      divider: slot({
        role: "separator",
        props: { value: "string" },
        selects: ownNode,
        present: isBlock("Divider"),
        attrs: (state, { key }) => {
          const axis = dataOf<DividerBlock>(state, key)?.axis;
          return { ...common(state, key), "aria-orientation": axis, "data-axis": axis };
        },
      }),
      button: slot<NodeProps, SurfaceButtonState>({
        role: "button",
        focus: "native",
        props: { value: "string" },
        selects: ownButton,
        present: isBlock("Button"),
        press: ({ key, api }, event) => api.press(key, event),
        state: (state, { key, api }) => api.blockState(key, "Button", state) as SurfaceButtonState,
        attrs: (state, { key }) => {
          const view = viewOf(state, key);
          const data = view?.data as ButtonBlock | undefined;
          const blocked = state.readOnly || state.pending || !data?.valid || !data.hasAction;
          return {
            ...common(state, key),
            "aria-label": view?.accessibility.label ?? iconName(state, data?.child),
            type: "button",
            "aria-disabled": blocked ? "true" : undefined,
            "data-pending": state.pressed === key ? "" : undefined,
          };
        },
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      "text-field": field<SurfaceTextFieldState>("TextField"),
      "check-box": field<SurfaceCheckBoxState>("CheckBox"),
      "choice-picker": field<SurfaceChoicePickerState>("ChoicePicker"),
      slider: field<SurfaceSliderState>("Slider"),
      "date-time-input": field<SurfaceDateTimeState>("DateTimeInput"),
      block: slot<NodeProps, { data: unknown }>({
        props: { value: "string" },
        selects: ownNode,
        present: (state, { key }) => {
          const view = viewOf(state, key);
          return view !== undefined && view.error === undefined;
        },
        state: (state, { key, api }) => api.blockState(key, "", state) as { data: unknown },
        attrs: (state, { key }) => common(state, key, true),
        bind: (el, { key, api }) => api.enterBlock(el, key),
      }),
      error: slot<NodeProps, { label: string }>({
        props: { value: "string" },
        selects: ownNode,
        present: (state, { key }) => viewOf(state, key)?.error !== undefined,
        state: () => ERROR_STATE,
        attrs: (state, { key }) => common(state, key),
      }),
    };
  },
});

export type {
  AudioPlayerBlock,
  ButtonBlock,
  CardBlock,
  CheckBoxBlock,
  ChoiceOption,
  ChoicePickerBlock,
  DateTimeInputBlock,
  DividerBlock,
  IconBlock,
  ImageBlock,
  ListBlock,
  ModalBlock,
  RowBlock,
  SliderBlock,
  TabsBlock,
  TextBlock,
  TextFieldBlock,
  VideoBlock,
} from "./blocks.js";
export type { BlockReader, BlockReaderContext, NodeAccessibility, NodeRef, NodeView } from "./tree.js";
