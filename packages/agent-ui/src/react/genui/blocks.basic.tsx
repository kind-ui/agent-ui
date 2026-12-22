"use client";

import type {
  CardBlock,
  NodeRef,
  SurfaceButtonState,
  SurfaceCheckBoxState,
  SurfaceChoicePickerState,
  SurfaceField,
  SurfaceSliderState,
  SurfaceTabsState,
  SurfaceTextFieldState,
} from "@kind-ui/agent-ui/genui";
import type { PasswordInputController } from "@ui-sdk/core/password-input";
import { Input } from "@ui-sdk/react/input";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input";
import { lazy, type ReactNode } from "react";
import { KindCheckbox, KindCheckboxGroup, KindCheckboxIndicator } from "../internal/checkbox.js";
import { KindRadio, KindRadioGroup, KindRadioIndicator } from "../internal/radio.js";
import {
  KindSelect,
  KindSelectContent,
  KindSelectItem,
  KindSelectItemIndicator,
  KindSelectTrigger,
  KindSelectValue,
} from "../internal/select.js";
import {
  KindSlider,
  KindSliderControl,
  KindSliderIndicator,
  KindSliderThumb,
  KindSliderTrack,
  KindSliderValue,
} from "../internal/slider.js";
import { KindTabs, KindTabsList, KindTabsPanel, KindTabsTab } from "../internal/tabs.js";
import { KindTextarea } from "../internal/textarea.js";
import { Markdown } from "../markdown.js";
import { parts, type SurfaceBlocks, SurfaceNode, SurfaceNodes } from "./surface.js";

type BlockProps = { value: string };

const children = ({ children }: { children: NodeRef[] }) => <SurfaceNodes nodes={children} />;
const child = ({ child }: { child: NodeRef | null }) => (child ? <SurfaceNode node={child} /> : null);

/** A field's visible label, and the messages of its checks that fail once a person changed it. */
function FieldParts({ field, children }: { field: SurfaceField; children: ReactNode }) {
  return (
    <>
      {field.label ? (
        <span id={field.labelId} data-genui-label="">
          {field.label}
        </span>
      ) : null}
      {children}
      {field.errors.length > 0 ? (
        <span id={field.errorId} data-genui-errors="">
          {field.errors.join(" ")}
        </span>
      ) : null}
    </>
  );
}

const described = (field: SurfaceField) => ({
  "aria-labelledby": field.label ? field.labelId : undefined,
  "aria-label": field.label ? undefined : field.name,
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

function Tabs({ value }: BlockProps) {
  return (
    <parts.Tabs value={value}>
      {({ tabs, controller }: SurfaceTabsState) => (
        <KindTabs controller={controller} defaultValue="0">
          {/* Tabs have no identity but their place, so each is keyed by its index. */}
          <KindTabsList>
            {tabs.map((tab, index) => (
              <KindTabsTab key={index} value={String(index)}>
                {tab.title}
              </KindTabsTab>
            ))}
          </KindTabsList>
          {tabs.map((tab, index) => (
            <KindTabsPanel key={index} value={String(index)}>
              {tab.child ? <SurfaceNode node={tab.child} /> : null}
            </KindTabsPanel>
          ))}
        </KindTabs>
      )}
    </parts.Tabs>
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
              <PasswordInputControl placeholder={field.placeholder} {...described(field)} />
              <PasswordInputToggle aria-label="Show password" />
            </PasswordInput>
          ) : (
            <Input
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
              aria-label={field.label ? undefined : field.name}
              aria-describedby={field.errors.length > 0 ? field.errorId : undefined}
              aria-invalid={field.errors.length > 0 ? true : undefined}
            >
              <KindCheckboxIndicator>{CHECK}</KindCheckboxIndicator>
            </KindCheckbox>
            <span>{field.label}</span>
          </label>
          {field.errors.length > 0 ? (
            <span id={field.errorId} data-genui-errors="">
              {field.errors.join(" ")}
            </span>
          ) : null}
        </>
      )}
    </parts.CheckBox>
  );
}

function choices(field: SurfaceChoicePickerState) {
  if (field.kind === "select")
    return (
      <KindSelect
        controller={field.controller as never}
        defaultValue={field.defaultValue as string | null}
        readOnly={field.readOnly}
        onValueChange={field.onValueChange}
        placeholder="Choose one"
      >
        <KindSelectTrigger {...described(field)}>
          <KindSelectValue />
        </KindSelectTrigger>
        <KindSelectContent>
          {field.options.map((option) => (
            <KindSelectItem key={option.value} value={option.value}>
              {option.label}
              <KindSelectItemIndicator>{CHECK}</KindSelectItemIndicator>
            </KindSelectItem>
          ))}
        </KindSelectContent>
      </KindSelect>
    );
  const shown = new Set(field.shown);
  const options = field.options.map((option) => (
    // biome-ignore lint/a11y/noLabelWithoutControl: the label wraps UI SDK's radio or checkbox, which it names.
    <label key={option.value} data-genui-option="" hidden={!shown.has(option)}>
      {field.kind === "radio" ? (
        <KindRadio value={option.value}>
          <KindRadioIndicator />
        </KindRadio>
      ) : (
        <KindCheckbox value={option.value}>
          <KindCheckboxIndicator>{CHECK}</KindCheckboxIndicator>
        </KindCheckbox>
      )}
      <span>{option.label}</span>
    </label>
  ));
  return field.kind === "radio" ? (
    <KindRadioGroup
      controller={field.controller as never}
      defaultValue={field.defaultValue as string | null}
      readOnly={field.readOnly}
      onValueChange={field.onValueChange}
      {...described(field)}
    >
      {options}
    </KindRadioGroup>
  ) : (
    <KindCheckboxGroup
      controller={field.controller as never}
      defaultValue={field.defaultValue as string[]}
      readOnly={field.readOnly}
      onValueChange={field.onValueChange}
      {...described(field)}
    >
      {options}
    </KindCheckboxGroup>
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

function Slider({ value }: BlockProps) {
  return (
    <parts.Slider value={value}>
      {(field: SurfaceSliderState) => (
        <FieldParts field={field}>
          <KindSlider
            controller={field.controller}
            defaultValue={field.defaultValue}
            min={field.min}
            max={field.max}
            step={field.step}
            readOnly={field.readOnly}
            onValueChange={field.onValueChange}
          >
            <KindSliderValue />
            <KindSliderControl>
              <KindSliderTrack>
                <KindSliderIndicator />
                <KindSliderThumb {...described(field)} />
              </KindSliderTrack>
            </KindSliderControl>
          </KindSlider>
        </FieldParts>
      )}
    </parts.Slider>
  );
}

const lazyBlock = (name: "Modal" | "DateTimeInput") =>
  lazy(() => import("./blocks.lazy.js").then((module) => ({ default: module[name] })));

/**
 * The basic catalog's 18 blocks. Modal and DateTimeInput load on first use, since their dialog and date and time
 * fields are bundled nowhere else in a chat.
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
  Tabs,
  Modal: lazyBlock("Modal"),
  Divider,
  Button,
  TextField,
  CheckBox,
  ChoicePicker,
  Slider,
  DateTimeInput: lazyBlock("DateTimeInput"),
};
