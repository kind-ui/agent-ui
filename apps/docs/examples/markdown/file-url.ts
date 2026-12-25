export function fileUrl(path: string) {
  const [, file, line] = /^(src\/[\w./-]+?)(?::(\d+))?$/.exec(path) ?? [];
  return file && `https://github.com/acme/app/blob/main/${file}${line ? `#L${line}` : ""}`;
}
