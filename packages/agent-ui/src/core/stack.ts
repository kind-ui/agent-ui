import { parse } from "stacktrace-parser";
import type { StackFrame } from "../types/index.js";

const UNKNOWN_FUNCTION = "<unknown>";
// V8's `at …` or the `fn@file` of SpiderMonkey and JavaScriptCore.
const FRAME = /^\s*(?:at\s|[^@]*@\S)/;

/**
 * Stack frames from a stack trace's text in V8, SpiderMonkey or JavaScriptCore's format, over `stacktrace-parser`.
 * Text before and after the frames is left out; unread lines between frames, and unread frame-shaped lines after them
 * (V8's `at async Promise.all (index 0)`), keep only `raw`.
 */
export const parseStack = (text: string): StackFrame[] => {
  const frames: StackFrame[] = [];
  let lastFrame = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const shaped = FRAME.test(raw);
    const [parsed] = shaped ? parse(raw) : [];
    if (!parsed && frames.length === 0) continue;
    const frame: StackFrame = { raw };
    if (parsed) {
      if (parsed.methodName !== UNKNOWN_FUNCTION) frame.fn = parsed.methodName;
      if (parsed.file) frame.file = parsed.file;
      if (parsed.lineNumber !== null) frame.line = parsed.lineNumber;
      if (parsed.column !== null) frame.column = parsed.column;
    }
    frames.push(frame);
    if (shaped) lastFrame = frames.length;
  }
  frames.length = lastFrame;
  return frames;
};

/** Whether a frame is in a library: as the host says, else when its file is under `node_modules/` or Node's own. */
export const isLibraryFrame = (frame: StackFrame): boolean =>
  frame.library ??
  (frame.file !== undefined &&
    (/node_modules[\\/]/.test(frame.file) ||
      frame.file.startsWith("node:") ||
      frame.file.startsWith("internal/")));
