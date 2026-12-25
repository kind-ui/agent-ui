import { ReadAloud } from "../../../../src/react/read-aloud.js";
import { fakeSpeech, readAloudText } from "../../shared/shell-keys.js";

const speech = fakeSpeech();

export const cases = {
  all: () => (
    <div className="p-6">
      <ReadAloud id="reader" speech={speech} text={readAloudText} />
    </div>
  ),
  "no-speech": () => (
    <div className="p-6">
      <ReadAloud id="reader" text={readAloudText} />
    </div>
  ),
};
