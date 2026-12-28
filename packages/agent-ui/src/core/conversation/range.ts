type VisibleRow = { index: number; key: string };

/** Inclusive endpoints of the visible rows. Overscan is excluded. */
export type ConversationVisibleRange = { first: VisibleRow; last: VisibleRow };

export function visibleRange(
  first: number,
  last: number,
  keyOf: (index: number) => string,
): ConversationVisibleRange {
  return { first: { index: first, key: keyOf(first) }, last: { index: last, key: keyOf(last) } };
}

export function frameRange(
  read: () => ConversationVisibleRange | null,
  listener: () => ((range: ConversationVisibleRange | null) => void) | undefined,
) {
  let last: ConversationVisibleRange | null | undefined;
  let frame: number | undefined;
  return {
    schedule() {
      if (frame !== undefined || !listener()) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        const notify = listener();
        if (!notify) return;
        const next = read();
        if (
          last === next ||
          (last &&
            next &&
            last.first.index === next.first.index &&
            last.last.index === next.last.index &&
            last.first.key === next.first.key &&
            last.last.key === next.last.key)
        )
          return;
        last = next;
        notify(next);
      });
    },
    reset() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = last = undefined;
    },
  };
}
