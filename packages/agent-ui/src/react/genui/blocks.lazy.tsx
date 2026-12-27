"use client";

import type {
  SurfaceChoicePickerState,
  SurfaceDateTimeState,
  SurfaceModalState,
  SurfaceSliderState,
  TabsBlock,
} from "@kind-ui/agent-ui/experimental/genui/surface";
import { DateInput } from "@ui-sdk/react/date-input";
import { KindDialog, KindDialogBackdrop, KindDialogClose, KindDialogContent } from "../internal/dialog.js";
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
import { KindTimeInput } from "../internal/time-input.js";
import { described, FieldParts } from "./blocks.basic.js";
import { parts, SurfaceNode } from "./surface.js";

type BlockProps = { value: string };

// A press on the trigger opens the dialog (the core hears it), so the trigger block stays the agent's own button.
export function Modal({ value }: BlockProps) {
  return (
    <parts.Modal value={value}>
      {({ trigger, content, open, onOpenChange, triggerId, label }: SurfaceModalState) => (
        <>
          <span id={triggerId} data-genui-trigger="">
            {trigger ? <SurfaceNode node={trigger} /> : null}
          </span>
          <KindDialog open={open} onOpenChange={onOpenChange}>
            <KindDialogBackdrop />
            <KindDialogContent aria-label={label} aria-labelledby={label ? undefined : triggerId}>
              {content ? <SurfaceNode node={content} /> : null}
              <KindDialogClose>Close</KindDialogClose>
            </KindDialogContent>
          </KindDialog>
        </>
      )}
    </parts.Modal>
  );
}

export function DateTimeInput({ value }: BlockProps) {
  return (
    <parts.DateTimeInput value={value}>
      {(field: SurfaceDateTimeState) => {
        // Two halves under one label are told apart by name.
        const half = (part: string) => ({
          ...described(field),
          ...(field.date &&
            field.time && { "aria-label": `${field.name}, ${part}`, "aria-labelledby": undefined }),
        });
        return (
          <FieldParts field={field}>
            <span data-genui-inputs="">
              {field.date ? (
                <DateInput
                  controller={field.date}
                  defaultValue={field.defaultDate}
                  {...(field.dateMin !== undefined ? { min: field.dateMin } : {})}
                  {...(field.dateMax !== undefined ? { max: field.dateMax } : {})}
                  readOnly={field.readOnly}
                  onValueChange={field.onDateChange}
                  {...half("date")}
                />
              ) : null}
              {field.time ? (
                <KindTimeInput
                  controller={field.time}
                  defaultValue={field.defaultTime}
                  {...(field.timeMin !== undefined ? { min: field.timeMin } : {})}
                  {...(field.timeMax !== undefined ? { max: field.timeMax } : {})}
                  readOnly={field.readOnly}
                  onValueChange={field.onTimeChange}
                  {...half("time")}
                />
              ) : null}
            </span>
          </FieldParts>
        );
      }}
    </parts.DateTimeInput>
  );
}

export function Slider({ value }: BlockProps) {
  return (
    <parts.Slider value={value}>
      {(field: SurfaceSliderState) => (
        <FieldParts field={field}>
          <KindSlider
            value={field.value}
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

// Lucide's check, as the radios and checkboxes draw it.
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

/** A single choice among more than 7 options, as a Select. */
export function SelectChoices({ field }: { field: SurfaceChoicePickerState }) {
  return (
    <KindSelect
      value={field.defaultValue as string | null}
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
}

export function Tabs({ value }: BlockProps) {
  return (
    <parts.Tabs value={value}>
      {({ tabs }: TabsBlock) => (
        <KindTabs defaultValue="0">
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
