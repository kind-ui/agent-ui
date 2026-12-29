"use client";

import { createFollowController } from "@kind-ui/agent-ui/core";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef } from "react";
import { ConversationJump, FollowMinimap } from "@/components/ui/conversation";

const messages = Array.from({ length: 100 }, (_, index) => ({
  id: `message-${index}`,
  text: index % 2 === 0 ? `Question ${index / 2 + 1}` : `Answer ${(index + 1) / 2}`,
}));
const turns = messages.flatMap((message, index) =>
  index % 2 === 0 ? [{ index, preview: { title: message.text } }] : [],
);

export default function HostVirtualizedConversation() {
  const viewport = useRef<HTMLDivElement>(null);
  const followRef = useRef<ReturnType<typeof createFollowController>>(null);
  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => 48,
    getItemKey: (index) => messages[index]?.id ?? index,
    onChange: () => followRef.current?.refresh(),
  });
  const follow = useMemo(
    () =>
      createFollowController({
        follow: "observe",
        initialCount: messages.length,
        scrollToIndex: (index, { behavior }) => virtualizer.scrollToIndex(index, { behavior }),
      }),
    [virtualizer],
  );
  useEffect(() => {
    followRef.current = follow;
    const element = viewport.current;
    const disconnect = element && follow.connect(element);
    return () => {
      followRef.current = null;
      disconnect?.();
    };
  }, [follow]);

  return (
    <div className="relative flex h-80 w-full max-w-xl rounded-xl border border-[var(--kind-color-border)]">
      <section
        ref={viewport}
        className="min-w-0 flex-1 overflow-auto"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: The scroll region must be keyboard-scrollable.
        tabIndex={0}
        aria-label="Conversation"
      >
        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((row) => (
            <div
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              style={{ position: "absolute", top: 0, width: "100%", transform: `translateY(${row.start}px)` }}
              className="px-4 py-3"
            >
              {messages[row.index]?.text}
            </div>
          ))}
        </div>
      </section>
      <FollowMinimap followController={follow} turns={turns} />
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
        <ConversationJump controller={follow} />
      </div>
    </div>
  );
}
