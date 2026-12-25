export type FileSearchMatch = {
  path: string;
  line?: number;
  preview?: string;
};

export function fileSearchMarkdown(matches: readonly FileSearchMatch[]): string {
  const groups = new Map<string, string[]>();
  for (const { path, line, preview } of matches) {
    const lines = groups.get(path) ?? [];
    if (!groups.has(path)) groups.set(path, lines);
    if (line !== undefined || preview)
      lines.push(line === undefined ? (preview ?? "") : `${line}: ${preview ?? ""}`);
  }
  return (
    [...groups]
      .map(([path, lines]) => {
        const text = [path.replace(/[\r\n]/g, "\\n"), ...lines].join("\n");
        const longest = (text.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 2);
        const fence = "`".repeat(longest + 1);
        return `${fence}text\n${text}\n${fence}`;
      })
      .join("\n\n") || "No matching files."
  );
}
