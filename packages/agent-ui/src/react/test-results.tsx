"use client";

import { testResultsPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { TreeItemData } from "@ui-sdk/react/tree";
import { type ComponentProps, memo } from "react";
import {
  KindTree,
  KindTreeGroup,
  KindTreeItem,
  KindTreeItemIndicator,
  KindTreeItemLabel,
} from "./internal/tree.js";
import { StackTrace } from "./stack-trace.js";

const parts = createParts(testResultsPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  meta: "span",
  content: "div",
  filter: "div",
  count: "button",
  tree: "div",
  item: "span",
  "item-status": "span",
  failure: "div",
  empty: "p",
});

// Lucide "chevron-right", see THIRD_PARTY_NOTICES.md.
const CHEVRON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export type TestResultsProps = ComponentProps<typeof parts.Root>;

/**
 * A test run as a step: its duration in the header, its counts beside it, which filter the tests when pressed, over a
 * tree of suites and tests in which a failed test opens to its message and stack trace. Any `children` replace the
 * default parts.
 */
export function TestResults({ children, ...props }: TestResultsProps) {
  return <parts.Root {...props}>{children !== undefined ? children : DEFAULT_PARTS}</parts.Root>;
}

export const TestResultsTrigger = parts.Trigger;
export const TestResultsIcon = parts.Icon;
export const TestResultsContent = parts.Content;

export type TestResultsTitleProps = ComponentProps<typeof parts.Title>;
const DEFAULT_TEST_RESULTS_TITLE_CHILDREN: TestResultsTitleProps["children"] = ({ title }) => title;

/** The `label`, else "Tests", unless you pass children. */
export function TestResultsTitle({
  children = DEFAULT_TEST_RESULTS_TITLE_CHILDREN,
  ...props
}: TestResultsTitleProps) {
  return <parts.Title {...props}>{children}</parts.Title>;
}

export type TestResultsMetaProps = ComponentProps<typeof parts.Meta>;
const DEFAULT_TEST_RESULTS_META_CHILDREN: TestResultsMetaProps["children"] = ({ duration }) => duration;

/** The run's duration, unless you pass children. */
export function TestResultsMeta({
  children = DEFAULT_TEST_RESULTS_META_CHILDREN,
  ...props
}: TestResultsMetaProps) {
  return <parts.Meta {...props}>{children}</parts.Meta>;
}

export type TestResultsFilterProps = ComponentProps<typeof parts.Filter>;

/** Holds the counts beside the trigger: a `TestResultsCount` for passed, failed and skipped, unless you pass children. */
export function TestResultsFilter({ children = COUNTS, ...props }: TestResultsFilterProps) {
  return <parts.Filter {...props}>{children}</parts.Filter>;
}

export type TestResultsCountProps = ComponentProps<typeof parts.Count>;
const DEFAULT_TEST_RESULTS_COUNT_CHILDREN: TestResultsCountProps["children"] = ({ text }) => text;

/**
 * A toggle button for the tests with its `value` (`"pass"`, `"fail"` or `"skip"`): pressing it shows only those, and
 * pressing it again shows every test. "3 passed", unless you pass children.
 */
export function TestResultsCount({
  children = DEFAULT_TEST_RESULTS_COUNT_CHILDREN,
  ...props
}: TestResultsCountProps) {
  return <parts.Count {...props}>{children}</parts.Count>;
}

const COUNTS = (
  <>
    <TestResultsCount value="pass" />
    <TestResultsCount value="fail" />
    <TestResultsCount value="skip" />
  </>
);

export type TestResultsTreeProps = ComponentProps<typeof parts.Tree>;
const DEFAULT_TEST_RESULTS_TREE_CHILDREN: TestResultsTreeProps["children"] = (tree) => (
  <KindTree {...tree}>
    <TestResultsRows items={tree.items} />
  </KindTree>
);

/** The suites and tests as a UI SDK Tree, with a row for each, unless you pass children. */
export function TestResultsTree({
  children = DEFAULT_TEST_RESULTS_TREE_CHILDREN,
  ...props
}: TestResultsTreeProps) {
  return <parts.Tree {...props}>{children}</parts.Tree>;
}

// Every row has an indicator, a passed or skipped test's an empty spacer that lines its name up with the others. It's
// hidden from agents, which hides UI SDK's Tree from them while the rows stay the Test Results'.
export type TestResultsRowsProps = { items: TreeItemData[] };

/** A Tree row for each item: a suite holds its tests, and a failed test its `TestResultsFailure`. */
export function TestResultsRows({ items }: TestResultsRowsProps) {
  return items.map((item) => <TestResultsRow key={item.value} item={item} />);
}

// Memoized by item, which core keeps while the host keeps its suite, so a streamed test renders only its suite's rows.
const TestResultsRow = memo(function TestResultsRow({ item }: { item: TreeItemData }) {
  return (
    <KindTreeItem value={item.value}>
      <KindTreeItemLabel>
        <KindTreeItemIndicator data-agent-hidden="">{item.children ? CHEVRON : null}</KindTreeItemIndicator>
        <TestResultsItem value={item.value} />
      </KindTreeItemLabel>
      {item.children ? (
        <KindTreeGroup>
          {item.children.length > 0 ? (
            <TestResultsRows items={item.children} />
          ) : (
            <TestResultsFailure value={item.value} />
          )}
        </KindTreeGroup>
      ) : null}
    </KindTreeItem>
  );
});

export type TestResultsItemProps = ComponentProps<typeof parts.Item>;
const DEFAULT_TEST_RESULTS_ITEM_CHILDREN: TestResultsItemProps["children"] = ({ name }) => (
  <>
    <span data-test-results-name="">{name}</span> <TestResultsItemStatus />
  </>
);

/**
 * A row's name and its status mark, unless you pass children. Its `value` is the suite's id or the test's
 * `suiteId/testId`. The duration is drawn after them.
 */
export function TestResultsItem({
  children = DEFAULT_TEST_RESULTS_ITEM_CHILDREN,
  ...props
}: TestResultsItemProps) {
  return <parts.Item {...props}>{children}</parts.Item>;
}

export type TestResultsItemStatusProps = ComponentProps<typeof parts.ItemStatus>;

/** A row's status mark, read as its status and duration, like "failed, 12 ms". */
export function TestResultsItemStatus(props: TestResultsItemStatusProps) {
  return <parts.ItemStatus {...props} />;
}

export type TestResultsFailureProps = ComponentProps<typeof parts.Failure>;
const DEFAULT_TEST_RESULTS_FAILURE_CHILDREN: TestResultsFailureProps["children"] = ({
  message,
  stack,
  motion,
}) => (
  <StackTrace
    {...(message ? { message } : {})}
    {...(stack !== undefined ? { stack } : {})}
    autoOpen="never"
    motion={motion}
  />
);

/** A failed test's message and stack trace, as a Stack Trace, unless you pass children. Its `value` is the test's. */
export function TestResultsFailure({
  children = DEFAULT_TEST_RESULTS_FAILURE_CHILDREN,
  ...props
}: TestResultsFailureProps) {
  return <parts.Failure {...props}>{children}</parts.Failure>;
}

export type TestResultsEmptyProps = ComponentProps<typeof parts.Empty>;
const DEFAULT_TEST_RESULTS_EMPTY_CHILDREN: TestResultsEmptyProps["children"] = ({ text }) => text;

/** What shows when the filter lets no test through, like "No failed tests", unless you pass children. */
export function TestResultsEmpty({
  children = DEFAULT_TEST_RESULTS_EMPTY_CHILDREN,
  ...props
}: TestResultsEmptyProps) {
  return <parts.Empty {...props}>{children}</parts.Empty>;
}

const DEFAULT_PARTS = (
  <>
    <TestResultsTrigger>
      <TestResultsIcon />
      <TestResultsTitle />
      <TestResultsMeta />
    </TestResultsTrigger>
    <TestResultsFilter />
    <TestResultsContent>
      <div data-test-results-panel="">
        <TestResultsTree />
        <TestResultsEmpty />
      </div>
    </TestResultsContent>
  </>
);
