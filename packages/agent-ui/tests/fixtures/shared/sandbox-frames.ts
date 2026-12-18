/** Generated HTML that reports what its sandbox let it do. */
export const PREVIEW_HTML = `<!doctype html><html><body style="margin:0;padding:16px;font:14px system-ui">
<h1 style="font-size:18px;margin:0 0 8px">Hello from the preview</h1><p id="checks"></p><script>
const checks = [];
const show = () => { document.getElementById("checks").textContent = checks.join(", "); };
document.addEventListener("securitypolicyviolation", (event) => { checks.push("csp " + event.effectiveDirective); show(); });
try { parent.document.title; checks.push("parent readable"); } catch { checks.push("parent blocked"); }
try { localStorage.length; checks.push("storage readable"); } catch { checks.push("storage blocked"); }
show();
fetch("https://example.com/").catch(() => {});
</script></body></html>`;
