import { untrack } from "svelte";
import { reducedMotion } from "$shared/lib/motion";

type Options = {
  count: () => number;
  scroller: () => HTMLElement | undefined;
  list: () => HTMLElement | undefined;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Fixed-pitch row windowing for the tab lists. Rows outside the scroll view
 * are replaced by padding on the list, so the scrollbar still reflects the
 * full list while only the visible rows stay in the DOM.
 */
export class VirtualRows {
  #options: Options;
  #threshold = 80;
  #overscan = 8;
  #measured = $state(false);
  #start = $state(0);
  #end = $state(0);

  constructor(options: Options) {
    this.#options = options;
  }

  get enabled(): boolean {
    return this.#options.count() > this.#threshold;
  }

  get start(): number {
    const count = this.#options.count();
    if (count <= this.#threshold) return 0;
    return this.#measured ? Math.min(this.#start, count) : 0;
  }

  get end(): number {
    const count = this.#options.count();
    if (count <= this.#threshold) return count;
    return this.#measured ? Math.min(this.#end, count) : Math.min(count, 32);
  }

  get padTop(): string {
    return this.enabled
      ? `calc(${this.start} * (var(--row-sidebar) + var(--sidebar-row-gap)))`
      : "0px";
  }

  get padBottom(): string {
    return this.enabled
      ? `calc(${this.#options.count() - this.end} * (var(--row-sidebar) + var(--sidebar-row-gap)))`
      : "0px";
  }

  #pitch(list: HTMLElement): number {
    const style = getComputedStyle(list);
    const row = parseFloat(style.getPropertyValue("--row-sidebar")) || 32;
    const gap = parseFloat(style.rowGap) || 0;
    return row + gap;
  }

  #measure() {
    const scroller = this.#options.scroller();
    const list = this.#options.list();
    const count = this.#options.count();
    if (!scroller || !list || count <= this.#threshold) return;
    const pitch = this.#pitch(list);
    if (pitch <= 0) return;
    const view = scroller.getBoundingClientRect();
    const rect = list.getBoundingClientRect();
    const listTop = rect.top - view.top + scroller.scrollTop - scroller.clientTop;
    const first = Math.floor((scroller.scrollTop - listTop) / pitch);
    const last = Math.ceil((scroller.scrollTop + scroller.clientHeight - listTop) / pitch);
    const nextStart = clamp(first - this.#overscan, 0, Math.max(0, count - 1));
    const nextEnd = clamp(Math.max(last + this.#overscan, nextStart + 1), 0, count);
    const measured = untrack(() => this.#measured);
    const start = untrack(() => this.#start);
    const end = untrack(() => this.#end);
    if (measured && start === nextStart && end === nextEnd) return;
    this.#start = nextStart;
    this.#end = nextEnd;
    this.#measured = true;
  }

  /** Wire scroll and resize listeners; call from an effect and return its cleanup. */
  wire(): () => void {
    const scroller = this.#options.scroller();
    const list = this.#options.list();
    if (!scroller || !list) return () => {};
    let frame = 0;
    const schedule = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        untrack(() => this.#measure());
      });
    };
    untrack(() => this.#measure());
    const onScroll = () => {
      if (untrack(() => this.enabled)) schedule();
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            untrack(() => this.#measure());
          });
    observer?.observe(scroller);
    observer?.observe(list);
    return () => {
      if (frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      scroller.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }

  /** Bring the row at this index into view, even when it is outside the window. */
  reveal(index: number): void {
    const scroller = this.#options.scroller();
    const list = this.#options.list();
    if (!scroller || !list || index < 0) return;
    const pitch = this.#pitch(list);
    if (pitch <= 0) return;
    const view = scroller.getBoundingClientRect();
    const rect = list.getBoundingClientRect();
    const listTop = rect.top - view.top + scroller.scrollTop - scroller.clientTop;
    const top = listTop + index * pitch;
    const bottom = top + pitch;
    const viewTop = scroller.scrollTop;
    const viewBottom = viewTop + scroller.clientHeight;
    const behavior = reducedMotion() ? "instant" : "smooth";
    if (top < viewTop) scroller.scrollTo({ top, behavior });
    else if (bottom > viewBottom)
      scroller.scrollTo({ top: bottom - scroller.clientHeight, behavior });
  }
}
