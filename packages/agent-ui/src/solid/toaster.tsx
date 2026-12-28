import { TOASTER_MESSAGES, type ToasterOptions, toastRegionQueue, translate } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import {
  createToaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/solid/toast";
import { omit, Show } from "solid-js";
import { useMessages } from "./internal/messages.js";

export { createToaster, toast } from "@ui-sdk/solid/toast";

const MARKS = {
  success: "complete",
  error: "error",
  warning: "warning",
  info: "info",
  loading: "running",
} as const;

export type ToasterProps = Omit<ComponentProps<typeof ToastRegion>, "children" | "toaster" | "shortcut"> &
  ToasterOptions;

// Shown only while the button's call is pending (controls.css).
const PendingMark = (props: ToasterOptions) => (
  <span
    data-kind-pending-mark=""
    data-status-mark=""
    data-status="running"
    data-motion={props.motion}
    aria-hidden="true"
  />
);

/** Where toasts show: place one near your app's root, then call `toast()` from anywhere. */
export function Toaster(props: ToasterProps) {
  const provided = useMessages();
  return (
    <ToastRegion
      data-kind-toaster=""
      data-motion={props.motion ?? "auto"}
      {...omit(props, "motion", "messages", "labels", "toaster", "shortcut")}
      toaster={toastRegionQueue(props.toaster, createToaster)}
      shortcut={props.shortcut === false ? null : props.shortcut}
    >
      {(toast) => (
        <Toast>
          <Show when={toast.type !== "default"}>
            <span
              data-toast-icon=""
              data-status-mark=""
              data-status={MARKS[toast.type as keyof typeof MARKS]}
              data-motion={props.motion ?? "auto"}
              aria-hidden="true"
            />
          </Show>
          <div data-toast-text="">
            <ToastTitle />
            <ToastDescription />
          </div>
          <Show when={toast.action}>
            {(action) => (
              <ToastAction data-kind-button="secondary" data-kind-size="sm">
                {action().label}
                <PendingMark motion={props.motion ?? "auto"} />
              </ToastAction>
            )}
          </Show>
          <Show when={toast.cancel}>
            {(cancel) => (
              <ToastClose action={cancel().onCancel} data-kind-button="" data-kind-size="sm">
                {cancel().label}
                <PendingMark motion={props.motion ?? "auto"} />
              </ToastClose>
            )}
          </Show>
          <Show when={toast.dismissible !== false}>
            <ToastClose
              aria-label={translate(TOASTER_MESSAGES, {
                messages: props.messages ?? provided(),
                labels: props.labels,
              })("dismiss")}
              data-toast-dismiss=""
              data-kind-icon-button=""
              data-kind-size="sm"
            />
          </Show>
        </Toast>
      )}
    </ToastRegion>
  );
}
