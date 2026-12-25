"use client";
import { createSpeechSynthesis } from "@kind-ui/agent-ui/core";
import { ReadAloud } from "@/components/ui/read-aloud";

const speech = createSpeechSynthesis();

export default function ReadAloudExample() {
  return (
    <ReadAloud
      speech={speech}
      text="Retries now wait a little longer each time, up to 30 seconds, so a flaky network no longer fails the export. Failed batches are kept and sent again on the next run."
    />
  );
}
