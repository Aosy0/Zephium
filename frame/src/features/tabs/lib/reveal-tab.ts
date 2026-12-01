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

/** Scrolls the tab list so the tab with this id is in view. */
export function revealTab(scroller: HTMLElement | undefined, id: string | null): void {
  if (!scroller || id === null) return;
  const row = scroller.querySelector<HTMLElement>(`[data-zephium-tab-id="${CSS.escape(id)}"]`);
  if (!row) return;
  const view = scroller.getBoundingClientRect();
  const target = row.getBoundingClientRect();
  const top = scrollTopFor(
    { scrollTop: scroller.scrollTop, top: view.top, bottom: view.bottom },
    { top: target.top, bottom: target.bottom },
  );
  if (top === null) return;
  scroller.scrollTo({ top, behavior: reducedMotion() ? "instant" : "smooth" });
}
