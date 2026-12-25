import type { ComponentProps } from "svelte";
import ReadAloud from "./ReadAloud.svelte";
import ReadAloudBar from "./ReadAloudBar.svelte";
import ReadAloudPause from "./ReadAloudPause.svelte";
import ReadAloudSpeed from "./ReadAloudSpeed.svelte";
import ReadAloudToggle from "./ReadAloudToggle.svelte";

export { ReadAloud, ReadAloudBar, ReadAloudPause, ReadAloudSpeed, ReadAloudToggle };
export type ReadAloudProps = ComponentProps<typeof ReadAloud>;
export type ReadAloudToggleProps = ComponentProps<typeof ReadAloudToggle>;
export type ReadAloudBarProps = ComponentProps<typeof ReadAloudBar>;
export type ReadAloudPauseProps = ComponentProps<typeof ReadAloudPause>;
export type ReadAloudSpeedProps = ComponentProps<typeof ReadAloudSpeed>;
