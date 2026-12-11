"use client";
import { useState } from "react";
import { ApprovalMode } from "@/components/ui/approval-mode";

export default function ApprovalModeExample() {
  const [value, setValue] = useState("ask");

  return <ApprovalMode value={value} onValueChange={setValue} learnMoreHref="#agent" />;
}
