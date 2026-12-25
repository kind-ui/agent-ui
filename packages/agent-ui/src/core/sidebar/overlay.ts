import { bindDrag, createPopup, dragThreshold, popupContent, popupState } from "@ui-sdk/core";
import { type DialogOpenChangeReason, dialogPreset } from "@ui-sdk/core/dialog";
import { createVelocityTracker, projectDistance } from "@ui-sdk/core/gesture";
import type { OverlayContent, OverlayContext, SidebarOpenChangeReason, SidebarOverlay } from "./sidebar.js";

const DISMISS_REASONS = new Set<string>(["outside-press", "escape-key"]);

// Loaded the first time the window is under `overlayBelow`, so a sidebar that's only ever beside the page never
// loads the popup runtime. The panel is a modal dialog where it stands, rather than moving into a drawer, so
// nothing in it mounts again across the breakpoint.
export const createOverlay = ({ context, open, setOpen }: OverlayContext): SidebarOverlay => {
  const { open: _closed, ...initial } = popupState({ open: false });
  context.store.set(initial);
  const popup = createPopup(
    Object.create(context, {
      options: {
        value: () =>
          Object.create(context.options(), {
            open: { get: open },
            modal: { value: true },
            onOpenChange: {
              value: (next: boolean, details: { reason: DialogOpenChangeReason; event?: Event }) => {
                const reason: SidebarOpenChangeReason = DISMISS_REASONS.has(details.reason)
                  ? (details.reason as SidebarOpenChangeReason)
                  : "imperative";
                setOpen(next, details.event ? { reason, event: details.event } : { reason });
              },
            },
          }),
      },
    }) as never,
    { preset: dialogPreset, slot: "heading" },
  );
  // Not its `connect`, which would count the panel beside the page as a popup for shortcuts.
  const { connect: _connect, ...content } = popupContent(
    (definition: unknown) => definition as never,
  ) as never as OverlayContent & { connect?: unknown };
  const tracker = createVelocityTracker();

  // A swipe toward the panel's own edge closes it: past half its width, or a flick that would carry it there.
  // The panel the popup holds, not the event's `currentTarget`, which is React's root when React hands the event.
  let el: HTMLElement | undefined;
  const swipe = (down: PointerEvent) => {
    const panel = el;
    if (!panel || down.button !== 0 || !open()) return;
    // 1 when the panel sits on the left, where moving left carries it toward its edge.
    const toEdge = (getComputedStyle(panel).direction === "rtl") === (panel.dataset.side === "end") ? 1 : -1;
    const width = panel.offsetWidth;
    let moved = 0;
    tracker.reset();
    bindDrag(panel, down, {
      threshold: dragThreshold,
      onStart: (event) => {
        if (Math.abs(event.clientY - down.clientY) > Math.abs(event.clientX - down.clientX)) return false;
        panel.setAttribute("data-swiping", "");
      },
      onMove: ({ x, event }) => {
        moved = Math.max(0, (down.clientX - x) * toEdge);
        tracker.add(event.timeStamp, moved);
        panel.style.setProperty("--kind-sidebar-swipe", `${moved * -toEdge}px`);
      },
      onEnd: (event, canceled) => {
        panel.removeAttribute("data-swiping");
        panel.style.removeProperty("--kind-sidebar-swipe");
        const carried = moved + projectDistance(tracker.velocity(event.timeStamp), 0.994);
        if (!canceled && carried > width / 2) setOpen(false, { reason: "drag", event });
      },
    });
  };

  return {
    internal: popup.internal,
    attrs: (state, part) => content.attrs(state, withInternal(part, popup.internal)),
    keydown: (event, part) => content.on.keydown(event, withInternal(part, popup.internal)),
    bind: (element, part) => {
      el = element;
      const unbind = content.bind(element, withInternal(part, popup.internal));
      return () => {
        el = undefined;
        unbind?.();
      };
    },
    swipe,
  };
};

// Popup content reads the popup through its part's api, which is Sidebar's.
const withInternal = <Part extends { api: object }>(part: Part, internal: unknown): Part =>
  Object.create(part, { api: { value: Object.create(part.api, { internal: { value: internal } }) } });
