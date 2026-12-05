<script lang="ts">
  import { onMount } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { commands } from "$shared/ipc/bindings";

  const current = getCurrentWindow();

  // The band draws the window's own buttons, so the native caption stands down
  // while it is here: one set of buttons, moving and pressing as one surface.
  onMount(() => {
    void commands.setCaptionFrame(true).catch(() => {});
    return () => {
      void commands.setCaptionFrame(false).catch(() => {});
    };
  });
</script>

<!-- Three 44px buttons and the paint's 3px padding: the column
     `windows_caption_paint.rs` gives the caption, drawn here instead. -->
<div class="caption-buttons">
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
      <rect x="1" y="1" width="8" height="8" />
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
      <path d="m1.5 1.5 7 7m0-7-7 7" />
    </svg>
  </button>
</div>

<style>
  .caption-buttons {
    display: flex;
    align-items: center;
  }

  .caption-buttons button {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    inline-size: 44px;
    block-size: 32px;
    border-radius: 4px;
    color: color-mix(in srgb, var(--color-text) 78%, transparent);
    transition:
      background-color var(--motion-instant) var(--ease-smooth),
      color var(--motion-instant) var(--ease-smooth);
  }

  .caption-buttons button:hover {
    background: color-mix(in srgb, var(--color-text) 10%, transparent);
    color: var(--color-text);
  }

  .caption-buttons button:active {
    background: color-mix(in srgb, var(--color-text) 18%, transparent);
  }

  .caption-buttons .close:hover {
    background: color-mix(in srgb, var(--color-danger) 20%, transparent);
    color: var(--color-danger);
  }

  .caption-buttons .close:active {
    background: color-mix(in srgb, var(--color-danger) 28%, transparent);
  }

  .glyph {
    inline-size: 10px;
    block-size: 10px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1;
  }
</style>
