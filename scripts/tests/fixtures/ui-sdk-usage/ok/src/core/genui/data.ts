import { ExpressionParser } from "@a2ui/web_core/expressions";
import { DataModel } from "@a2ui/web_core/state";
import type { MotionMode } from "../motion/presets.js";

export const model = () => new DataModel({});
export const parser = () => new ExpressionParser();
export type Motion = MotionMode;
