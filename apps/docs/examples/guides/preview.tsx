"use client";
import { type ReactNode, useEffect, useState } from "react";
import { preferRoute, serveChat } from "./demo-server";

/** Renders a guide's chat with its `/api/chat` answered in the browser. */
export default function Preview({
  route,
  children,
}: {
  route: Parameters<typeof serveChat>[0];
  children: ReactNode;
}) {
  // Answered from the first render, since a chat list fetches as it's made, before this component's effects run.
  const [first] = useState(() => (typeof window === "undefined" ? undefined : serveChat(route)));
  useEffect(() => {
    first?.();
    return serveChat(route);
  }, [first, route]);
  const use = () => preferRoute(route);
  return (
    <div className="contents" onPointerDownCapture={use} onKeyDownCapture={use} onFocusCapture={use}>
      {children}
    </div>
  );
}
