import { defineReadAloud } from "../../../../src/web/read-aloud.js";
import { fakeSpeech, readAloudText } from "../../shared/shell-keys.js";

const page =
  (withSpeech = true) =>
  (root: HTMLElement) => {
    defineReadAloud();
    const wrapper = document.createElement("div");
    wrapper.className = "p-6";
    const reader = document.createElement("kind-read-aloud");
    reader.id = "reader";
    if (withSpeech) reader.speech = fakeSpeech();
    reader.text = readAloudText;
    wrapper.append(reader);
    root.append(wrapper);
  };

export const cases = { all: page(), "no-speech": page(false) };
