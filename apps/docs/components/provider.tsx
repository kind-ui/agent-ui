"use client";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import SearchDialog from "@/components/search";

// The theme script runs from the server's HTML before first paint. React 19
// reports a script it renders on the client, so the client copy is marked as
// data; the script element already suppresses the attribute's hydration warning.
const theme = {
  scriptProps: typeof window === "undefined" ? undefined : { type: "application/json" },
};

export function Provider({ children }: { children: ReactNode }) {
  return (
    <RootProvider search={{ SearchDialog }} theme={theme}>
      {children}
    </RootProvider>
  );
}
