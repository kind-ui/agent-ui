<!-- Where toasts show: place one near your app's root, then call `toast()` from anywhere. -->
<script lang="ts">
  import { TOASTER_MESSAGES, toastRegionQueue, toastRemovals, translate } from "@kind-ui/agent-ui/core";
  import {
    createToaster,
    Toast,
    ToastAction,
    ToastClose,
    type ToastContent,
    type ToastData,
    ToastDescription,
    ToastRegion,
    ToastTitle,
  } from "@ui-sdk/svelte/toast";
  import { getMessages } from "../internal/messages.js";
  import type { ToasterProps } from "./types.js";

  const MARKS = {
    success: "complete",
    error: "error",
    warning: "warning",
    info: "info",
    loading: "running",
  } as const;

  let {
    motion = "auto",
    toaster,
    shortcut,
    messages,
    labels,
    content: toastContent,
    onRemove,
    ...props
  }: ToasterProps = $props();
  const provided = getMessages();
  const removals = toastRemovals(() => onRemove);
  const mounted = (id: string) => () => {
    removals.mount(id);
    return () => removals.unmount(id);
  };
  const dismiss = $derived(translate(TOASTER_MESSAGES, { messages: messages ?? provided(), labels })("dismiss"));
</script>

{#snippet content(label: ToastContent)}{#if typeof label === "function"}{@render label()}{:else}{label}{/if}<span
    data-kind-pending-mark=""
    data-status-mark=""
    data-status="running"
    data-motion={motion}
    aria-hidden="true"
  ></span>{/snippet}

<ToastRegion
  data-kind-toaster=""
  data-motion={motion}
  toaster={toastRegionQueue(toaster, createToaster)}
  shortcut={shortcut === false ? null : shortcut}
  {...props}
>
  {#snippet children(toast: ToastData<ToastContent>)}
    <Toast
      >{#if toast.type !== "default"}<span
          data-toast-icon=""
          data-status-mark=""
          data-status={MARKS[toast.type]}
          data-motion={motion}
          aria-hidden="true"
        ></span>{/if}<div data-toast-text="" {@attach mounted(toast.id)}
        >{#if toastContent}{@render toastContent(toast)}{:else}<ToastTitle /><ToastDescription />{/if}</div
      >{#if toast.action}<ToastAction
          data-kind-button="secondary"
          data-kind-size="sm">{@render content(toast.action.label)}</ToastAction
        >{/if}{#if toast.cancel}<ToastClose action={toast.cancel.onCancel} data-kind-button="" data-kind-size="sm"
          >{@render content(toast.cancel.label)}</ToastClose
        >{/if}{#if toast.dismissible !== false}<ToastClose
          aria-label={dismiss}
          data-toast-dismiss=""
          data-kind-icon-button=""
          data-kind-size="sm"
        />{/if}</Toast
    >
  {/snippet}
</ToastRegion>
