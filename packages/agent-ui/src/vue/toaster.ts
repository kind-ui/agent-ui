import {
  type MotionMode,
  TOASTER_MESSAGES,
  type ToasterOptions,
  toastRegionQueue,
  toastRemovals,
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
import { type Component, defineComponent, h, type PropType, type Slot } from "vue";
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

type Removals = ReturnType<typeof toastRemovals>;

const mark = (status: string, motion: MotionMode, attrs: Record<string, string>) =>
  h("span", {
    ...attrs,
    "data-status-mark": "",
    "data-status": status,
    "data-motion": motion,
    "aria-hidden": "true",
  });

const renderToast = (
  { toast }: { toast: ToastData },
  motion: MotionMode,
  dismiss: string,
  removals: Removals,
  content: Slot | undefined,
) =>
  h(
    Toast,
    {
      onVnodeMounted: () => removals.mount(toast.id),
      onVnodeUnmounted: () => removals.unmount(toast.id),
    },
    () => [
      toast.type !== "default" ? mark(MARKS[toast.type], motion, { "data-toast-icon": "" }) : null,
      h(
        "div",
        { "data-toast-text": "" },
        content ? content({ toast }) : [h(ToastTitle), h(ToastDescription)],
      ),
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
    ],
  );

/** Where toasts show: place one near your app's root, then call `toast()` from anywhere. */
export const Toaster = defineComponent({
  name: "Toaster",
  inheritAttrs: false,
  props: {
    motion: { type: String as PropType<MotionMode>, default: "auto" },
    messages: Object as PropType<ToasterOptions["messages"]>,
    labels: Object as PropType<ToasterOptions["labels"]>,
  },
  emits: ["remove"],
  setup(props, { attrs, slots, emit }) {
    const provided = useMessages();
    const removals = toastRemovals(() => (id) => emit("remove", id));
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
          content: undefined,
          default: (scope: { toast: ToastData }) =>
            renderToast(
              scope,
              props.motion,
              translate(TOASTER_MESSAGES, {
                messages: props.messages ?? provided?.value,
                labels: props.labels,
              })("dismiss"),
              removals,
              slots.content,
            ),
        },
      );
  },
}) as unknown as new () => {
  $props: ToasterProps;
  /** `content` shows in place of each toast's title and description, and gets `{ toast }`. */
  $slots: { content?: (scope: { toast: ToastData }) => unknown };
};
