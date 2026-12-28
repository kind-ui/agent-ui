export type ScrollViewportProps = {
  tabIndex?: number;
  tabindex?: number | string;
};

export const scrollViewportProps = { tabIndex: "number", tabindex: "string" } as const;

export function scrollTabIndex(props: ScrollViewportProps): string {
  return String(props.tabIndex ?? props.tabindex ?? 0);
}
