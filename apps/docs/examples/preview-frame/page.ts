// A page an agent wrote, as it would hand it back.
export const page = `<!doctype html>
<html>
  <body style="margin:0;font-family:system-ui;background:#fafaf9;color:#1c1917">
    <main style="max-width:36rem;margin:0 auto;padding:3rem 1.5rem">
      <p style="margin:0;color:#57534e;font-size:.875rem">Release notes</p>
      <h1 style="margin:.5rem 0 1rem;font-size:2rem">Faster builds, smaller bundles</h1>
      <p style="line-height:1.6">Builds now reuse their cache across branches, and every entry ships 12% smaller.</p>
      <button id="count" style="padding:.5rem 1rem;border-radius:999px;border:1px solid #d6d3d1;background:white">
        Liked by 0
      </button>
    </main>
    <script>
      let likes = 0;
      const button = document.getElementById("count");
      button.onclick = () => { button.textContent = "Liked by " + ++likes; };
    </script>
  </body>
</html>`;
