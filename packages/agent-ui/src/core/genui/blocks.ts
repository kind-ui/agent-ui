import { isObject, type Json } from "./evaluate.js";
import type { BlockReader, NodeRef } from "./tree.js";

// What each basic catalog block renders, read from its resolved props. Props are the agent's, checked only for
// structure on the client (spec §5), so every reader takes what it can use and drops the rest: a value of the
// wrong type reads as the property's default.

const text = (value: unknown) => (typeof value === "string" ? value : "");
const optional = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const oneOf = <Value extends string>(value: unknown, values: readonly Value[], fallback: Value): Value =>
  values.includes(value as Value) ? (value as Value) : fallback;
const ref = (value: unknown): NodeRef | null =>
  isObject(value) && typeof value.key === "string" && typeof value.type === "string"
    ? (value as NodeRef)
    : null;
const refs = (value: unknown): NodeRef[] =>
  Array.isArray(value) ? value.map(ref).filter((each) => each !== null) : [];

/** `@checks`, read: whether no error-severity check fails, and the messages of those that do. */
export type Checked = { valid: boolean; errors: string[] };

const checked = (props: Json): Checked => ({
  valid: props.isValid !== false,
  errors: Array.isArray(props.validationErrors)
    ? props.validationErrors.filter((each): each is string => typeof each === "string" && each !== "")
    : [],
});

export type TextBlock = { text: string; variant: "body" | "caption" };
export type ImageBlock = {
  url: string | undefined;
  description: string | undefined;
  fit: "contain" | "cover" | "fill" | "none" | "scale-down";
  variant: "icon" | "avatar" | "smallFeature" | "mediumFeature" | "largeFeature" | "header";
};
export type IconBlock = { name: string | undefined; svgPath: string | undefined };
export type VideoBlock = { url: string | undefined; posterUrl: string | undefined };
export type AudioPlayerBlock = { url: string | undefined; description: string | undefined };
export type Justify = "start" | "center" | "end" | "spaceBetween" | "spaceAround" | "spaceEvenly" | "stretch";
export type Align = "start" | "center" | "end" | "stretch";
export type RowBlock = { children: NodeRef[]; justify: Justify; align: Align; explicitAlignment?: boolean };
export type ListBlock = { children: NodeRef[]; direction: "vertical" | "horizontal"; align: Align };
export type CardBlock = { child: NodeRef | null };
export type TabsBlock = { tabs: { title: string; child: NodeRef | null }[] };
export type ModalBlock = { trigger: NodeRef | null; content: NodeRef | null };
export type DividerBlock = { axis: "horizontal" | "vertical" };
export type ButtonBlock = Checked & {
  child: NodeRef | null;
  variant: "default" | "primary" | "borderless";
  hasAction: boolean;
};
export type TextFieldBlock = Checked & {
  label: string;
  value: string;
  placeholder: string | undefined;
  variant: "shortText" | "longText" | "number" | "obscured";
};
export type CheckBoxBlock = Checked & { label: string; value: boolean };
export type ChoiceOption = { label: string; value: string };
export type ChoicePickerBlock = Checked & {
  label: string;
  options: ChoiceOption[];
  value: string[];
  multiple: boolean;
  chips: boolean;
  filterable: boolean;
};
export type SliderBlock = Checked & { label: string; min: number; max: number; step: number; value: number };
export type DateTimeInputBlock = Checked & {
  label: string;
  value: string;
  date: boolean;
  time: boolean;
  min: string | undefined;
  max: string | undefined;
};

const JUSTIFY: readonly Justify[] = [
  "start",
  "center",
  "end",
  "spaceBetween",
  "spaceAround",
  "spaceEvenly",
  "stretch",
];
const ALIGN: readonly Align[] = ["start", "center", "end", "stretch"];
const FIT = {
  contain: "contain",
  cover: "cover",
  fill: "fill",
  none: "none",
  scaleDown: "scale-down",
} as const;

export const basicReaders: Readonly<Record<string, BlockReader>> = {
  Text: (props): TextBlock => ({
    text: text(props.text),
    variant: oneOf(props.variant, ["body", "caption"], "body"),
  }),
  Image: (props): ImageBlock => ({
    url: optional(props.url),
    description: optional(props.description),
    fit: FIT[oneOf(props.fit, ["contain", "cover", "fill", "none", "scaleDown"], "fill")],
    variant: oneOf(
      props.variant,
      ["icon", "avatar", "smallFeature", "mediumFeature", "largeFeature", "header"],
      "mediumFeature",
    ),
  }),
  Icon: (props): IconBlock => ({
    name: typeof props.name === "string" ? props.name : undefined,
    svgPath: isObject(props.name) ? optional(props.name.svgPath) : undefined,
  }),
  Video: (props): VideoBlock => ({ url: optional(props.url), posterUrl: optional(props.posterUrl) }),
  AudioPlayer: (props): AudioPlayerBlock => ({
    url: optional(props.url),
    description: optional(props.description),
  }),
  Row: (props): RowBlock => ({
    children: refs(props.children),
    justify: oneOf(props.justify, JUSTIFY, "start"),
    align: oneOf(props.align, ALIGN, "stretch"),
    explicitAlignment: props.justify !== undefined || props.align !== undefined,
  }),
  Column: (props): RowBlock => ({
    children: refs(props.children),
    justify: oneOf(props.justify, JUSTIFY, "start"),
    align: oneOf(props.align, ALIGN, "stretch"),
  }),
  List: (props): ListBlock => ({
    children: refs(props.children),
    direction: oneOf(props.direction, ["vertical", "horizontal"], "vertical"),
    align: oneOf(props.align, ALIGN, "stretch"),
  }),
  Card: (props): CardBlock => ({ child: ref(props.child) }),
  Tabs: (props): TabsBlock => ({
    tabs: (Array.isArray(props.tabs) ? props.tabs : []).flatMap((tab) =>
      isObject(tab) ? [{ title: text(tab.title), child: ref(tab.child) }] : [],
    ),
  }),
  Modal: (props): ModalBlock => ({ trigger: ref(props.trigger), content: ref(props.content) }),
  Divider: (props): DividerBlock => ({ axis: oneOf(props.axis, ["horizontal", "vertical"], "horizontal") }),
  Button: (props): ButtonBlock => ({
    ...checked(props),
    child: ref(props.child),
    variant: oneOf(props.variant, ["default", "primary", "borderless"], "default"),
    hasAction: props.action === true,
  }),
  TextField: (props): TextFieldBlock => ({
    ...checked(props),
    label: text(props.label),
    value: text(props.value),
    placeholder: optional(props.placeholder),
    variant: oneOf(props.variant, ["shortText", "longText", "number", "obscured"], "shortText"),
  }),
  CheckBox: (props): CheckBoxBlock => ({
    ...checked(props),
    label: text(props.label),
    value: props.value === true,
  }),
  ChoicePicker: (props): ChoicePickerBlock => {
    const options = (Array.isArray(props.options) ? props.options : []).flatMap((option) =>
      isObject(option) && typeof option.value === "string"
        ? [{ label: text(option.label) || option.value, value: option.value }]
        : [],
    );
    const values = new Set(options.map((option) => option.value));
    return {
      ...checked(props),
      label: text(props.label),
      options,
      value: (Array.isArray(props.value) ? props.value : []).filter(
        (each): each is string => typeof each === "string" && values.has(each),
      ),
      multiple: props.variant === "multipleSelection",
      chips: props.displayStyle === "chips",
      filterable: props.filterable === true,
    };
  },
  Slider: (props): SliderBlock => {
    const min = number(props.min) ?? 0;
    const max = Math.max(number(props.max) ?? 100, min);
    const steps = Math.round(number(props.steps) ?? 0);
    const value = number(props.value) ?? min;
    return {
      ...checked(props),
      label: text(props.label),
      min,
      max,
      step: steps >= 1 && max > min ? (max - min) / steps : 1,
      value: Math.min(Math.max(value, min), max),
    };
  },
  DateTimeInput: (props): DateTimeInputBlock => {
    const time = props.enableTime === true;
    return {
      ...checked(props),
      label: text(props.label),
      value: text(props.value),
      date: props.enableDate === true || !time,
      time,
      min: optional(props.min),
      max: optional(props.max),
    };
  },
};
