import { reducedMotion } from "$shared/lib/motion";

/**
 * The scrollTop that brings a row inside the view, or null when it already is.
 * Measured by hand rather than with scrollIntoView, which would also move the
 * window's own document.
 */
export function scrollTopFor(
  view: { scrollTop: number; top: number; bottom: number },
  row: { top: number; bottom: number },
): number | null {
  if (row.top < view.top) return view.scrollTop + row.top - view.top;
  if (row.bottom > view.bottom) return view.scrollTop + row.bottom - view.bottom;
  return null;
}

/**
 * Scrolls the tab list so the tab with this id is in view, and reports whether
 * the row existed. Virtual lists use that answer to scroll their window instead.
 */
export function revealTab(scroller: HTMLElement | undefined, id: string | null): boolean {
  if (!scroller || id === null) return false;
  const row = scroller.querySelector<HTMLElement>(`[data-zephium-tab-id="${CSS.escape(id)}"]`);
  if (!row) return false;
  const view = scroller.getBoundingClientRect();
  const target = row.getBoundingClientRect();
  const top = scrollTopFor(
    { scrollTop: scroller.scrollTop, top: view.top, bottom: view.bottom },
    { top: target.top, bottom: target.bottom },
  );
  if (top !== null) scroller.scrollTo({ top, behavior: reducedMotion() ? "instant" : "smooth" });
  return true;
}
