"use client";

import type { SurfaceDateTimeState, SurfaceModalState } from "@kind-ui/agent-ui/genui";
import { DateInput } from "@ui-sdk/react/date-input";
import { KindDialog, KindDialogBackdrop, KindDialogClose, KindDialogContent } from "../internal/dialog.js";
import { KindTimeInput } from "../internal/time-input.js";
import { parts, SurfaceNode } from "./surface.js";

type BlockProps = { value: string };

// The trigger opens the dialog through its controller, so the trigger block stays the agent's own button.
export function Modal({ value }: BlockProps) {
  return (
    <parts.Modal value={value}>
      {({ trigger, content, controller, triggerId, label }: SurfaceModalState) => (
        <>
          <span id={triggerId} data-genui-trigger="">
            {trigger ? <SurfaceNode node={trigger} /> : null}
          </span>
          <KindDialog controller={controller}>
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
        const described = {
          "aria-describedby": field.errors.length > 0 ? field.errorId : undefined,
          "aria-invalid": field.errors.length > 0 ? true : undefined,
        };
        return (
          <>
            {field.label ? (
              <span id={field.labelId} data-genui-label="">
                {field.label}
              </span>
            ) : null}
            <span data-genui-inputs="">
              {field.date ? (
                <DateInput
                  controller={field.date}
                  defaultValue={field.defaultDate}
                  min={field.dateMin}
                  max={field.dateMax}
                  readOnly={field.readOnly}
                  onValueChange={field.onDateChange}
                  aria-label={field.time ? `${field.name}, date` : field.name}
                  {...described}
                />
              ) : null}
              {field.time ? (
                <KindTimeInput
                  controller={field.time}
                  defaultValue={field.defaultTime}
                  min={field.timeMin}
                  max={field.timeMax}
                  readOnly={field.readOnly}
                  onValueChange={field.onTimeChange}
                  aria-label={field.date ? `${field.name}, time` : field.name}
                  {...described}
                />
              ) : null}
            </span>
            {field.errors.length > 0 ? (
              <span id={field.errorId} data-genui-errors="">
                {field.errors.join(" ")}
              </span>
            ) : null}
          </>
        );
      }}
    </parts.DateTimeInput>
  );
}
