import { PreviewFrame } from "../../../../src/react/preview-frame.js";
import { PREVIEW_HTML } from "../../shared/sandbox-frames.js";

const CLASS = "m-4 w-[56rem] max-w-[calc(100vw-2rem)]";

export const cases = {
  html: () => <PreviewFrame id="preview" label="Landing page" html={PREVIEW_HTML} className={CLASS} />,
  url: (params: URLSearchParams) => (
    <PreviewFrame id="preview" src={params.get("src") ?? ""} className={CLASS} />
  ),
  "same-origin": () => <PreviewFrame id="preview" src="/" className={CLASS} />,
  scheme: () => <PreviewFrame id="preview" src="javascript:alert(1)" className={CLASS} />,
};
