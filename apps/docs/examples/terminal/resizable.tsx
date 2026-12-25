import { Terminal } from "@/components/ui/terminal";

const output = Array.from({ length: 40 }, (_, index) => `✓ Task ${index + 1} finished`).join("\n");

export default function ResizableTerminalExample() {
  return (
    <Terminal
      command="npm run verify"
      output={output}
      exitCode={0}
      defaultOpen
      resizable
      className="w-full"
    />
  );
}
