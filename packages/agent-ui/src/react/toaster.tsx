"use client";

import type { ToasterOptions } from "@kind-ui/agent-ui/core";
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/react/toast";
import type { ComponentProps } from "react";

export { createToaster, toast } from "@ui-sdk/react/toast";

const MARKS = {
  success: "complete",
  error: "error",
  warning: "warning",
  info: "info",
  loading: "running",
} as const;

export type ToasterProps = Omit<ComponentProps<typeof ToastRegion>, "children"> & ToasterOptions;

// Shown only while the button's call is pending (controls.css).
const PendingMark = ({ motion }: ToasterOptions) => (
  <span
    data-kind-pending-mark=""
    data-status-mark=""
    data-status="running"
    data-motion={motion}
    aria-hidden="true"
  />
);

/** Where toasts show: place one near your app's root, then call `toast()` from anywhere. */
export function Toaster({ motion = "auto", ...props }: ToasterProps) {
  return (
    <ToastRegion data-kind-toaster="" data-motion={motion} {...props}>
      {(toast) => (
        <Toast>
          {toast.type !== "default" && (
            <span
              data-toast-icon=""
              data-status-mark=""
              data-status={MARKS[toast.type]}
              data-motion={motion}
              aria-hidden="true"
            />
          )}
          <div data-toast-text="">
            <ToastTitle />
            <ToastDescription />
          </div>
          {toast.action && (
            <ToastAction data-kind-button="secondary" data-kind-size="sm">
              {toast.action.label}
              <PendingMark motion={motion} />
            </ToastAction>
          )}
          {toast.cancel && (
            <ToastClose
              {...(toast.cancel.onCancel ? { action: toast.cancel.onCancel } : {})}
              data-kind-button=""
              data-kind-size="sm"
            >
              {toast.cancel.label}
              <PendingMark motion={motion} />
            </ToastClose>
          )}
          {toast.dismissible !== false && (
            <ToastClose
              aria-label="Dismiss"
              data-toast-dismiss=""
              data-kind-icon-button=""
              data-kind-size="sm"
            />
          )}
        </Toast>
      )}
    </ToastRegion>
  );
}
