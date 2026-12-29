import { codeSpans, stepGroupHeaderPrimitive, stepGroupPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit } from "solid-js";

const parts = createParts(stepGroupPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
  content: "div",
  children: "div",
  viewport: "div",
  rows: "div",
  row: "div",
});

const header = createParts(stepGroupHeaderPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
});

export type StepGroupHeaderProps = ComponentProps<typeof header.Root>;

/**
 * A disclosure for work rows rendered elsewhere by the host. Pass `children`, a `StepGroupHeaderTrigger` holding the
 * parts, your own icon or a trailing time among them, to arrange it yourself.
 */
export function StepGroupHeader(props: StepGroupHeaderProps) {
  return (
    <header.Root {...omit(props, "children")}>
      {(() => {
        const children = props.children;
        return children !== undefined ? (
          children
        ) : (
          <StepGroupHeaderTrigger>
            <StepGroupHeaderIcon />
            <StepGroupHeaderTitle />
            <StepGroupHeaderMeta />
          </StepGroupHeaderTrigger>
        );
      })()}
    </header.Root>
  );
}

export const StepGroupHeaderTrigger = header.Trigger;
/** The header's status mark. Leave it out for an icon of your own. */
export const StepGroupHeaderIcon = header.Icon;

export type StepGroupHeaderTitleProps = ComponentProps<typeof header.Title>;

/** The work in words, with code as `code`, unless you pass children. */
export function StepGroupHeaderTitle(props: StepGroupHeaderTitleProps) {
  return <header.Title {...props}>{props.children ?? ((state) => <Code text={state.title} />)}</header.Title>;
}

export type StepGroupHeaderMetaProps = ComponentProps<typeof header.Meta>;

/** "3 of 5", "1 waiting" or the duration, unless you pass children. */
export function StepGroupHeaderMeta(props: StepGroupHeaderMetaProps) {
  return <header.Meta {...props}>{props.children ?? ((state) => state.meta)}</header.Meta>;
}

export type StepGroupProps = Omit<ComponentProps<typeof parts.Root>, "children"> & {
  /** The group's content: the steps, like a `StepList` of `Tool`s, `Terminal`s or `Subagent`s, or anything else. */
  children?: JSX.Element;
};

/**
 * One line that names a turn's work and opens to its content. Its `children` are that content, the host's own steps
 * or anything else; to arrange the parts yourself, use `StepGroupRoot`.
 */
export function StepGroup(props: StepGroupProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      <StepGroupTrigger>
        <StepGroupIcon />
        <StepGroupTitle />
        <StepGroupMeta />
      </StepGroupTrigger>
      <StepGroupContent>
        <StepGroupChildren>{props.children}</StepGroupChildren>
      </StepGroupContent>
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const StepGroupRoot = parts.Root;
export const StepGroupTrigger = parts.Trigger;
export const StepGroupIcon = parts.Icon;
export const StepGroupContent = parts.Content;
export const StepGroupChildren = parts.Children;
export const StepGroupViewport = parts.Viewport;
export const StepGroupRows = parts.Rows;
export const StepGroupRow = parts.Row;

// Text with its backticks as `code`.
function Code(props: { text: string }) {
  return (
    <For each={codeSpans(props.text)} keyed={false}>
      {(piece, index) => (index % 2 ? <code>{piece()}</code> : <>{piece()}</>)}
    </For>
  );
}

export type StepGroupTitleProps = ComponentProps<typeof parts.Title>;

/** The work in words, with code as `code`, unless you pass children. */
export function StepGroupTitle(props: StepGroupTitleProps) {
  return (
    <parts.Title {...omit(props, "children")}>
      {props.children ?? ((state: { title: string }) => <Code text={state.title} />)}
    </parts.Title>
  );
}

export type StepGroupMetaProps = ComponentProps<typeof parts.Meta>;

/** "3 of 5", "1 waiting", "1 failed · 41 sec" or the duration, unless you pass children. */
export function StepGroupMeta(props: StepGroupMetaProps) {
  return (
    <parts.Meta {...omit(props, "children")}>
      {props.children ?? ((state: { meta: string }) => state.meta)}
    </parts.Meta>
  );
}
