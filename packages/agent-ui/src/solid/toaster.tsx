import {
  TOASTER_MESSAGES,
  type ToasterOptions,
  toastRegionQueue,
  toastRemovals,
  translate,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import {
  createToaster,
  Toast,
  ToastAction,
  ToastClose,
  type ToastData,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/solid/toast";
import { omit, onCleanup, Show } from "solid-js";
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
  ToasterOptions & {
    /** What each toast shows in place of its title and description, like a progress bar or a link. */
    content?: ((toast: ToastData<JSX.Element>) => JSX.Element) | undefined;
  };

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
  const removals = toastRemovals(() => props.onRemove);
  return (
    <ToastRegion
      data-kind-toaster=""
      data-motion={props.motion ?? "auto"}
      {...omit(props, "motion", "messages", "labels", "toaster", "shortcut", "content", "onRemove")}
      toaster={toastRegionQueue(props.toaster, createToaster)}
      shortcut={props.shortcut === false ? null : props.shortcut}
    >
      {(toast) => {
        removals.mount(toast.id);
        onCleanup(() => removals.unmount(toast.id));
        return (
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
              <Show
                when={props.content}
                fallback={
                  <>
                    <ToastTitle />
                    <ToastDescription />
                  </>
                }
              >
                {(content) => content()(toast as ToastData<JSX.Element>)}
              </Show>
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
        );
      }}
    </ToastRegion>
  );
}
