<script lang="ts">
  import { thumbMark, type ThumbMark } from "../lib/scroll-thumb";

  let {
    scroller,
    revision = 0,
  }: {
    /** The list this bar stands beside. */
    scroller: HTMLElement | undefined;
    /** Anything that changes the list's length; the scroller's box may not. */
    revision?: number;
  } = $props();

  let mark = $state<ThumbMark | null>(null);
  /** Where the pointer took hold, and where the list stood then. */
  let held: { y: number; top: number } | null = null;

  function measure() {
    mark =
      scroller === undefined
        ? null
        : thumbMark({
            top: scroller.scrollTop,
            height: scroller.clientHeight,
            content: scroller.scrollHeight,
          });
  }

  $effect(() => {
    // A row added or removed changes the content height without resizing the
    // box, so the mark is taken again whenever the list's length changes.
    void revision;
    if (!scroller) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    scroller.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", measure);
    };
  });

  function press(event: PointerEvent) {
    if (event.button !== 0 || !scroller || mark === null) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    held = { y: event.clientY, top: scroller.scrollTop };
  }

  function move(event: PointerEvent) {
    if (held === null || mark === null || !scroller) return;
    const room = scroller.clientHeight - mark.length;
    if (room <= 0) return;
    const ratio = (scroller.scrollHeight - scroller.clientHeight) / room;
    scroller.scrollTo({ top: held.top + (event.clientY - held.y) * ratio, behavior: "instant" });
  }

  /** A wheel over the bar turns the list, as it does over the platform's. */
  function turn(event: WheelEvent) {
    if (!scroller) return;
    event.preventDefault();
    scroller.scrollBy({ top: event.deltaY, behavior: "instant" });
  }

  /** A press beside the thumb turns a page, as the platform's track does. */
  function track(event: PointerEvent) {
    if (event.button !== 0 || event.target !== event.currentTarget) return;
    if (!scroller || mark === null) return;
    event.preventDefault();
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const page = scroller.clientHeight;
    const above = event.clientY - box.top < mark.offset;
    scroller.scrollBy({ top: above ? -page : page, behavior: "instant" });
  }

  function release(event: PointerEvent) {
    const element = event.currentTarget as HTMLElement;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    held = null;
  }
</script>

<!--
  The tab bar's own bar, drawn rather than left to the platform: Chromium
  paints a thumb as long as the list's ratio, which is a sliver once a space
  holds a thousand tabs, so the length comes from scroll-thumb instead. The
  strip keeps its gutter as padding and hides the platform's bar, so this bar
  is all the pointer can hit: hover, drag, track and wheel are its own.
-->
<div
  class="tab-scrollbar"
  aria-hidden="true"
  role="presentation"
  data-tauri-drag-region="false"
  onpointerdown={track}
  onwheel={turn}
>
  {#if mark}
    <div
      class="tab-scrollbar-thumb"
      role="presentation"
      style:block-size={`${mark.length}px`}
      style:transform={`translateY(${mark.offset}px)`}
      onpointerdown={press}
      onpointermove={move}
      onpointerup={release}
      onpointercancel={release}
      onlostpointercapture={release}
    ></div>
  {/if}
</div>

<style>
  /* Over the gutter the scroller keeps as padding. The whole column takes the
     pointer, because nothing platform-drawn is left underneath it. */
  .tab-scrollbar {
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    inline-size: 12px;
    pointer-events: auto;
  }

  .tab-scrollbar-thumb {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    border: 4px solid transparent;
    border-radius: var(--radius-capsule);
    background-color: var(--scroll-thumb);
    background-clip: padding-box;
    pointer-events: auto;
    touch-action: none;
    transition: background-color var(--motion-base) var(--ease-smooth);
  }

  .tab-scrollbar-thumb:hover {
    border-width: 2px;
    background-color: var(--scroll-thumb-hover);
  }
</style>
