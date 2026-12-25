import { ReadAloud } from "../../../../src/solid/read-aloud.js";
import { fakeSpeech, readAloudText } from "../../shared/shell-keys.js";

const speech = fakeSpeech();

export const cases = {
  all: () => (
    <div class="p-6">
      <ReadAloud id="reader" speech={speech} text={readAloudText} />
    </div>
  ),
  "no-speech": () => (
    <div class="p-6">
      <ReadAloud id="reader" text={readAloudText} />
    </div>
  ),
};
