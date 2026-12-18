/** Saves `text` as a file named `name`, through a link the browser downloads from and that never joins the page. */
export function downloadText(text: string, name: string, type = "text/plain"): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // A frame later, since some browsers read the URL after `click` returns.
  setTimeout(() => URL.revokeObjectURL(url));
}
