"use client";

import { type TranscriptSearchState, transcriptPrimitive } from "@kind-ui/agent-ui/core";
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, Fragment, memo } from "react";

const parts = createParts(transcriptPrimitive, {
  root: "div",
  search: "div",
  count: "span",
  viewport: "div",
  list: "div",
  segment: "div",
  speaker: "span",
  seek: "button",
  time: "span",
  text: "p",
  word: "span",
});

export type TranscriptProps = ComponentProps<typeof parts.Root>;

/**
 * Speaker-labelled, timed segments with a search, marking the segment and word playing at `currentTime`. Any
 * `children` replace the default parts.
 */
export function Transcript({ children, ...props }: TranscriptProps) {
  return <parts.Root {...props}>{children !== undefined ? children : DEFAULT_PARTS}</parts.Root>;
}

/** A time as a button that seeks to its segment, rendered only while `onSeek` is set. Holds a `TranscriptTime`. */
export const TranscriptSeek = parts.Seek;
/** Scrolls the segments. Holds a `TranscriptList`. */
export const TranscriptViewport = parts.Viewport;

const marked = (segments: { text: string; match: boolean }[]) =>
  segments.map((segment, index) => (segment.match ? <mark key={index}>{segment.text}</mark> : segment.text));

const searchField = ({ controller, defaultValue, label }: TranscriptSearchState) => (
  <InputGroup>
    <Input
      type="search"
      controller={controller}
      defaultValue={defaultValue}
      aria-label={label}
      placeholder="Search"
      data-agent-hidden=""
    />
    <TranscriptCount />
    <InputClear aria-label="Clear search" data-agent-hidden="" />
  </InputGroup>
);

export type TranscriptSearchProps = ComponentProps<typeof parts.Search>;

/** A search field with the match count and a clear button, unless you pass children. Pass the state to UI SDK Input. */
export function TranscriptSearch({ children = searchField, ...props }: TranscriptSearchProps) {
  return <parts.Search {...props}>{children}</parts.Search>;
}

export type TranscriptCountProps = ComponentProps<typeof parts.Count>;

const defaultCount: NonNullable<TranscriptCountProps["children"]> = ({ text }) => text;

/** "3 matches" while there's a search, unless you pass children. */
export function TranscriptCount({ children = defaultCount, ...props }: TranscriptCountProps) {
  return <parts.Count {...props}>{children}</parts.Count>;
}

export type TranscriptListProps = ComponentProps<typeof parts.List>;

const defaultList: NonNullable<TranscriptListProps["children"]> = ({ rows }) =>
  rows.map((row) => <TranscriptSegment key={row.key} value={row.key} />);

/** A `TranscriptSegment` for each segment in view, unless you pass children. */
export function TranscriptList({ children = defaultList, ...props }: TranscriptListProps) {
  return <parts.List {...props}>{children}</parts.List>;
}

export type TranscriptSegmentProps = ComponentProps<typeof parts.Segment>;

const defaultSegment: NonNullable<TranscriptSegmentProps["children"]> = ({ canSeek }) => (
  <>
    <div data-transcript-header="">
      <TranscriptSpeaker />
      {canSeek ? (
        <TranscriptSeek>
          <TranscriptTime />
        </TranscriptSeek>
      ) : (
        <TranscriptTime />
      )}
    </div>
    <TranscriptText />
  </>
);

/**
 * The segment whose id is `value`: its speaker, its time, and its text, unless you pass children. Memoized, so
 * segments playback doesn't reach aren't rendered again.
 */
export const TranscriptSegment = memo(function TranscriptSegment({
  children = defaultSegment,
  ...props
}: TranscriptSegmentProps) {
  return <parts.Segment {...props}>{children}</parts.Segment>;
});

export type TranscriptSpeakerProps = ComponentProps<typeof parts.Speaker>;

const defaultSpeaker: NonNullable<TranscriptSpeakerProps["children"]> = ({ speaker }) => marked(speaker);

/** The speaker, with what the search matched marked, unless you pass children. */
export function TranscriptSpeaker({ children = defaultSpeaker, ...props }: TranscriptSpeakerProps) {
  return <parts.Speaker {...props}>{children}</parts.Speaker>;
}

export type TranscriptTimeProps = ComponentProps<typeof parts.Time>;

const defaultTime: NonNullable<TranscriptTimeProps["children"]> = ({ time }) => time;

/** When the segment starts, like "1:05", unless you pass children. */
export function TranscriptTime({ children = defaultTime, ...props }: TranscriptTimeProps) {
  return <parts.Time {...props}>{children}</parts.Time>;
}

export type TranscriptTextProps = ComponentProps<typeof parts.Text>;

const defaultText: NonNullable<TranscriptTextProps["children"]> = ({ words }) =>
  words.map((value, index) => (
    <Fragment key={value}>
      {index > 0 && " "}
      <TranscriptWord value={value} />
    </Fragment>
  ));

/** A `TranscriptWord` for each of the segment's words, a space apart, or its whole text, unless you pass children. */
export function TranscriptText({ children = defaultText, ...props }: TranscriptTextProps) {
  return <parts.Text {...props}>{children}</parts.Text>;
}

export type TranscriptWordProps = ComponentProps<typeof parts.Word>;

const defaultWord: NonNullable<TranscriptWordProps["children"]> = ({ text }) => marked(text);

/**
 * The word whose `value` is `"<segment id>/<index>"`, or a segment's whole text without words, with what the search
 * matched marked, unless you pass children. Memoized, so only the words playback starts and stops render again.
 */
export const TranscriptWord = memo(function TranscriptWord({
  children = defaultWord,
  ...props
}: TranscriptWordProps) {
  return <parts.Word {...props}>{children}</parts.Word>;
});

// Shared, so playback doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <TranscriptSearch />
    <TranscriptViewport>
      <TranscriptList />
    </TranscriptViewport>
  </>
);
