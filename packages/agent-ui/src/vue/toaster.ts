import {
  type MotionMode,
  TOASTER_MESSAGES,
  type ToasterOptions,
  toastRegionQueue,
  translate,
} from "@kind-ui/agent-ui/core";
import {
  createToaster,
  Toast,
  ToastAction,
  ToastClose,
  type ToastData,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/vue/toast";
import { type Component, defineComponent, h, type PropType } from "vue";
import { useMessages } from "./internal/messages.js";

export { createToaster, toast } from "@ui-sdk/vue/toast";

const MARKS = {
  success: "complete",
  error: "error",
  warning: "warning",
  info: "info",
  loading: "running",
} as const;

export type ToasterProps = ToasterOptions & { "aria-label"?: string };

const mark = (status: string, motion: MotionMode, attrs: Record<string, string>) =>
  h("span", {
    ...attrs,
    "data-status-mark": "",
    "data-status": status,
    "data-motion": motion,
    "aria-hidden": "true",
  });

const renderToast = ({ toast }: { toast: ToastData }, motion: MotionMode, dismiss: string) =>
  h(Toast, null, () => [
    toast.type !== "default" ? mark(MARKS[toast.type], motion, { "data-toast-icon": "" }) : null,
    h("div", { "data-toast-text": "" }, [h(ToastTitle), h(ToastDescription)]),
    // The pending marks show only while the button's call is pending (controls.css).
    toast.action
      ? h(ToastAction, { "data-kind-button": "secondary", "data-kind-size": "sm" }, () => [
          toast.action?.label,
          mark("running", motion, { "data-kind-pending-mark": "" }),
        ])
      : null,
    toast.cancel
      ? h(
          ToastClose,
          { action: toast.cancel.onCancel, "data-kind-button": "", "data-kind-size": "sm" },
          () => [toast.cancel?.label, mark("running", motion, { "data-kind-pending-mark": "" })],
        )
      : null,
    toast.dismissible !== false
      ? h(ToastClose, {
          "aria-label": dismiss,
          "data-toast-dismiss": "",
          "data-kind-icon-button": "",
          "data-kind-size": "sm",
        })
      : null,
  ]);

/** Where toasts show: place one near your app's root, then call `toast()` from anywhere. */
export const Toaster = defineComponent({
  name: "Toaster",
  inheritAttrs: false,
  props: {
    motion: { type: String as PropType<MotionMode>, default: "auto" },
    messages: Object as PropType<ToasterOptions["messages"]>,
    labels: Object as PropType<ToasterOptions["labels"]>,
  },
  setup(props, { attrs, slots }) {
    const provided = useMessages();
    return () =>
      h(
        ToastRegion as Component,
        {
          "data-kind-toaster": "",
          "data-motion": props.motion,
          ...attrs,
          toaster: toastRegionQueue(attrs.toaster as ToasterOptions["toaster"], createToaster),
          shortcut: attrs.shortcut === false ? null : attrs.shortcut,
        },
        {
          ...slots,
          default: (scope: { toast: ToastData }) =>
            renderToast(
              scope,
              props.motion,
              translate(TOASTER_MESSAGES, {
                messages: props.messages ?? provided?.value,
                labels: props.labels,
              })("dismiss"),
            ),
        },
      );
  },
}) as unknown as new () => { $props: ToasterProps };
