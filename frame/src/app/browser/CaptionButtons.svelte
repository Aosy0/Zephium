<script lang="ts">
  import { onMount } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { commands } from "$shared/ipc/bindings";

  const current = getCurrentWindow();

  // The band draws the window's own buttons, so the native caption stands down
  // while it is here: one set of buttons, moving and pressing as one surface.
  let zoomed = $state(false);
  let active = $state(true);

  onMount(() => {
    let disposed = false;
    const offs: (() => void)[] = [];
    const keep = (off: () => void) => {
      if (disposed) off();
      else offs.push(off);
    };
    void commands.setCaptionFrame(true).catch(() => {});
    // The native caption draws the restore glyph while zoomed and dims its ink
    // while the window is inactive; these buttons read the same two states.
    void current
      .isMaximized()
      .then((value) => {
        if (!disposed) zoomed = value;
      })
      .catch(() => {});
    void current
      .isFocused()
      .then((value) => {
        if (!disposed) active = value;
      })
      .catch(() => {});
    void current
      .onResized(() => {
        void current
          .isMaximized()
          .then((value) => {
            if (!disposed) zoomed = value;
          })
          .catch(() => {});
      })
      .then(keep)
      .catch(() => {});
    void current
      .onFocusChanged(({ payload }) => {
        active = payload;
      })
      .then(keep)
      .catch(() => {});
    return () => {
      disposed = true;
      for (const off of offs) off();
      void commands.setCaptionFrame(false).catch(() => {});
    };
  });
</script>

<!-- Three 44px buttons and the paint's 3px padding: the column
     `windows_caption_paint.rs` gives the caption, drawn here instead. -->
<div class="caption-buttons" class:active>
  <button
    type="button"
    aria-label="Minimize"
    title="Minimize"
    onclick={() => void current.minimize()}
  >
    <svg class="glyph" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M.5 5.5h9" />
    </svg>
  </button>
  <button
    type="button"
    aria-label="Maximize or restore"
    title="Maximize or restore"
    onclick={() => void current.toggleMaximize()}
  >
    <svg class="glyph" viewBox="0 0 10 10" aria-hidden="true">
      {#if zoomed}
        <path d="M2.5.5H9.5V7.5" />
        <rect x=".5" y="2.5" width="7" height="7" />
      {:else}
        <rect x="1" y="1" width="8" height="8" />
      {/if}
    </svg>
  </button>
  <button
    type="button"
    class="close"
    aria-label="Close"
    title="Close"
    onclick={() => void current.close()}
  >
    <svg class="glyph" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M1 1 9 9M9 1 1 9" />
    </svg>
  </button>
</div>

<style>
  .caption-buttons {
    display: flex;
    align-items: center;
  }

  /* The native paint draws every state of these buttons, so the frame copies
     its numbers rather than the interface's own chrome recipes: 44x32 cells,
     a fill inset 2px across and 3px down with a 4px radius, and ink that
     dims while the window is inactive. Nothing tweens; the caption never
     did. */
  .caption-buttons button {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    inline-size: 44px;
    block-size: 32px;
    color: var(--color-caption-ink-inactive);
  }

  .caption-buttons.active button {
    color: var(--color-caption-ink);
  }

  .caption-buttons button::before {
    content: "";
    position: absolute;
    inset: 3px 2px;
    border-radius: 4px;
    background: transparent;
  }

  .caption-buttons button:hover::before {
    background: var(--color-caption-fill);
  }

  .caption-buttons button:active::before {
    background: var(--color-caption-fill-pressed);
  }

  .caption-buttons button:hover {
    color: var(--color-caption-ink);
  }

  .caption-buttons .close:hover::before {
    background: var(--color-caption-close);
  }

  .caption-buttons .close:active::before {
    background: var(--color-caption-close-pressed);
  }

  .caption-buttons .close:hover,
  .caption-buttons .close:active {
    color: var(--color-caption-ink-close);
  }

  .glyph {
    inline-size: 10px;
    block-size: 10px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1;
  }
</style>
