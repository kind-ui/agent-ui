/** The sidebar's "New" pill. Outside the sidebar (breadcrumb, previous and next) the name shows without it. */
export function NewBadge() {
  return (
    <span className="ms-auto hidden shrink-0 rounded-full bg-sky-500/15 px-1.5 font-medium text-[0.6875rem] text-sky-700 leading-4 in-[#nd-sidebar]:inline-block in-[#nd-sidebar-mobile]:inline-block dark:bg-sky-400/15 dark:text-sky-300">
      <span className="sr-only">, </span>New
    </span>
  );
}
