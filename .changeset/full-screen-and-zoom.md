---
"@kind-ui/agent-ui": minor
---

Preview Frame, Tool Frame and a Code Block's diagram (Markdown's `mermaid()`) can go full screen, where they are in the page, so a frame keeps running and nothing below it moves, and zoom there with buttons, `+`, `-` and `0`, Ctrl and a scroll, or a trackpad pinch, each step announced. New parts: `PreviewFrameSurface`, `PreviewFrameFullScreen`, `PreviewFrameZoomOut`, `PreviewFrameZoomReset` and `PreviewFrameZoomIn`, the same on Tool Frame with `ToolFrameToolbar`; a custom arrangement wraps its parts in the Surface. Agents get `expand`, `collapse`, `zoomIn`, `zoomOut` and `resetZoom`. A Tool Frame view's MCP Apps `ui/request-display-mode` now goes full screen and back, and the view hears its mode. A diagram that fails to draw offers Retry (`retryDiagram`), which loads Mermaid again if loading it failed. Attachments show a video's first frame, and Retry on a failed upload asks once until the host changes the item, as Uploader's does.
