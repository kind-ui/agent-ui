"use client";

import type {
  CardBlock,
  NodeRef,
  SurfaceButtonState,
  SurfaceCheckBoxState,
  SurfaceChoicePickerState,
  SurfaceField,
  SurfaceTextFieldState,
} from "@kind-ui/agent-ui/experimental/genui/surface";
import type { CheckboxGroupController } from "@ui-sdk/core/checkbox";
import type { PasswordInputController } from "@ui-sdk/core/password-input";
import type { RadioGroupController } from "@ui-sdk/core/radio";
import { Checkbox, CheckboxGroup } from "@ui-sdk/react/checkbox";
import { Input } from "@ui-sdk/react/input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { lazy, type ReactNode, Suspense } from "react";
import { KindCheckbox, KindCheckboxGroup, KindCheckboxIndicator } from "../internal/checkbox.js";
import { KindRadio, KindRadioGroup, KindRadioIndicator } from "../internal/radio.js";
import { KindTextarea } from "../internal/textarea.js";
import { Markdown } from "../markdown.js";
import { parts, type SurfaceBlocks, SurfaceNode, SurfaceNodes } from "./surface.js";

type BlockProps = { value: string };

const children = ({ children }: { children: NodeRef[] }) => <SurfaceNodes nodes={children} />;
const child = ({ child }: { child: NodeRef | null }) => (child ? <SurfaceNode node={child} /> : null);

/** The messages of a field's checks that fail, once a person changed it. */
export function FieldErrors({ field }: { field: SurfaceField }) {
  return field.errors.length > 0 ? (
    <span id={field.errorId} data-genui-errors="">
      {field.errors.join(" ")}
    </span>
  ) : null;
}

/** A field's visible label over its control, and its errors under it. A press on the label focuses a text field. */
export function FieldParts({ field, children }: { field: SurfaceField; children: ReactNode }) {
  return (
    <>
      {field.label ? (
        <label id={field.labelId} htmlFor={field.controlId} data-genui-label="">
          {field.label}
        </label>
      ) : null}
      {children}
      <FieldErrors field={field} />
    </>
  );
}

export const described = (field: SurfaceField) => ({
  "aria-label": field.labelId ? undefined : field.name,
  "aria-labelledby": field.labelId,
  "aria-description": field.description,
  "aria-describedby": field.errors.length > 0 ? field.errorId : undefined,
  "aria-invalid": field.errors.length > 0 ? true : undefined,
});

function Text({ value }: BlockProps) {
  return (
    <parts.Text value={value}>
      {({ text, extensions }) => <Markdown source={text} extensions={extensions} />}
    </parts.Text>
  );
}

const Image = ({ value }: BlockProps) => <parts.Image value={value} />;
const Icon = ({ value }: BlockProps) => <parts.Icon value={value} />;
const Video = ({ value }: BlockProps) => <parts.Video value={value} />;
const AudioPlayer = ({ value }: BlockProps) => <parts.AudioPlayer value={value} />;
const Row = ({ value }: BlockProps) => <parts.Row value={value}>{children}</parts.Row>;
const Column = ({ value }: BlockProps) => <parts.Column value={value}>{children}</parts.Column>;
const Card = ({ value }: BlockProps) => (
  <parts.Card value={value}>{child as (state: CardBlock) => ReactNode}</parts.Card>
);
const Divider = ({ value }: BlockProps) => <parts.Divider value={value} />;

function List({ value }: BlockProps) {
  return (
    <parts.List value={value}>
      {({ children }) =>
        children.map((node) => (
          <parts.ListItem key={node.key} value={node.key}>
            <SurfaceNode node={node} />
          </parts.ListItem>
        ))
      }
    </parts.List>
  );
}

// The mark shows only while the button's call is pending (controls.css).
const PENDING_MARK = (
  <span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true" />
);

function Button({ value }: BlockProps) {
  return (
    <parts.Button value={value}>
      {({ child }: SurfaceButtonState) => (
        <>
          {PENDING_MARK}
          {child ? <SurfaceNode node={child} /> : null}
        </>
      )}
    </parts.Button>
  );
}

function TextField({ value }: BlockProps) {
  return (
    <parts.TextField value={value}>
      {(field: SurfaceTextFieldState) => (
        <FieldParts field={field}>
          {field.kind === "textarea" ? (
            <KindTextarea
              id={field.controlId}
              controller={field.controller}
              defaultValue={field.defaultValue}
              readOnly={field.readOnly}
              placeholder={field.placeholder}
              onValueChange={field.onValueChange}
              rows={3}
              {...described(field)}
            />
          ) : field.kind === "password" ? (
            // Hidden from agents, so only a person types a secret.
            <PasswordInput
              controller={field.controller as PasswordInputController}
              defaultValue={field.defaultValue}
              readOnly={field.readOnly}
              onValueChange={field.onValueChange}
              autoComplete="off"
              data-agent-hidden=""
            >
              <PasswordInputControl
                id={field.controlId}
                placeholder={field.placeholder}
                {...described(field)}
              />
              <PasswordInputToggle aria-label="Show password" />
            </PasswordInput>
          ) : (
            <Input
              id={field.controlId}
              controller={field.controller}
              defaultValue={field.defaultValue}
              readOnly={field.readOnly}
              placeholder={field.placeholder}
              inputMode={field.inputMode}
              onValueChange={field.onValueChange}
              {...described(field)}
            />
          )}
        </FieldParts>
      )}
    </parts.TextField>
  );
}

// Lucide's check, as Question's checkboxes draw it.
const CHECK = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

function CheckBox({ value }: BlockProps) {
  return (
    <parts.CheckBox value={value}>
      {(field: SurfaceCheckBoxState) => (
        <>
          {/* biome-ignore lint/a11y/noLabelWithoutControl: the label wraps UI SDK's checkbox, which it names. */}
          <label data-genui-option="">
            <KindCheckbox
              controller={field.controller}
              defaultChecked={field.defaultChecked}
              readOnly={field.readOnly}
              onCheckedChange={field.onCheckedChange}
              {...described(field)}
            >
              <KindCheckboxIndicator>{CHECK}</KindCheckboxIndicator>
            </KindCheckbox>
            <span id={field.labelId}>{field.label}</span>
          </label>
          <FieldErrors field={field} />
        </>
      )}
    </parts.CheckBox>
  );
}

function choices(field: SurfaceChoicePickerState) {
  if (field.kind === "select")
    return (
      <Suspense fallback={null}>
        <SelectChoices field={field} />
      </Suspense>
    );
  const shown = new Set(field.shown);
  // A chip is its label: the bare parts, since the Kind ones' utilities would outrank the chip's own styles.
  const [Group, Item, Boxes, Box] = field.chips
    ? [RadioGroup, Radio, CheckboxGroup, Checkbox]
    : [KindRadioGroup, KindRadio, KindCheckboxGroup, KindCheckbox];
  const options = field.options.map((option) => (
    // biome-ignore lint/a11y/noLabelWithoutControl: the label wraps UI SDK's radio or checkbox, which it names.
    <label key={option.value} data-genui-option="" hidden={!shown.has(option)}>
      {field.kind === "radio" ? (
        <Item value={option.value}>{field.chips ? null : <KindRadioIndicator />}</Item>
      ) : (
        <Box value={option.value}>
          {field.chips ? null : <KindCheckboxIndicator>{CHECK}</KindCheckboxIndicator>}
        </Box>
      )}
      <span>{option.label}</span>
    </label>
  ));
  return field.kind === "radio" ? (
    <Group
      controller={field.controller as RadioGroupController}
      defaultValue={field.defaultValue as string | null}
      readOnly={field.readOnly}
      onValueChange={field.onValueChange}
      {...described(field)}
    >
      {options}
    </Group>
  ) : (
    <Boxes
      controller={field.controller as CheckboxGroupController}
      defaultValue={field.defaultValue as string[]}
      readOnly={field.readOnly}
      onValueChange={field.onValueChange}
      {...described(field)}
    >
      {options}
    </Boxes>
  );
}

function ChoicePicker({ value }: BlockProps) {
  return (
    <parts.ChoicePicker value={value}>
      {(field: SurfaceChoicePickerState) => (
        <FieldParts field={field}>
          {field.filter ? (
            <Input
              controller={field.filter}
              onValueChange={field.onFilterChange}
              placeholder="Filter"
              aria-label={`Filter ${field.name}`}
              data-genui-filter=""
            />
          ) : null}
          {choices(field)}
        </FieldParts>
      )}
    </parts.ChoicePicker>
  );
}

const lazyPart = <Name extends "Tabs" | "Modal" | "DateTimeInput" | "Slider" | "SelectChoices">(name: Name) =>
  lazy(() => import("./blocks.lazy.js").then((module) => ({ default: module[name] })));
const SelectChoices = lazyPart("SelectChoices");

/**
 * The basic catalog's 18 blocks. Tabs, Modal, DateTimeInput, Slider and a ChoicePicker's Select load on first use,
 * since a chat bundles their tabs, dialog, fields and list nowhere else.
 */
export const basicBlocks: SurfaceBlocks = {
  Text,
  Image,
  Icon,
  Video,
  AudioPlayer,
  Row,
  Column,
  List,
  Card,
  Tabs: lazyPart("Tabs"),
  Modal: lazyPart("Modal"),
  Divider,
  Button,
  TextField,
  CheckBox,
  ChoicePicker,
  Slider: lazyPart("Slider"),
  DateTimeInput: lazyPart("DateTimeInput"),
};
