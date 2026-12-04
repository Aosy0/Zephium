<script lang="ts">
  import { Cancel01Icon, MinusSignIcon } from "@hugeicons/core-free-icons";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import Icon from "$shared/ui/Icon";
</script>

<div class="flex gap-0.5 pr-2">
  <button
    type="button"
    class="window-button"
    aria-label="Minimize"
    title="Minimize"
    onclick={() => void getCurrentWindow().minimize()}
  >
    <Icon icon={MinusSignIcon} size={13} />
  </button>
  <button
    type="button"
    class="window-button"
    aria-label="Maximize or restore"
    title="Maximize or restore"
    onclick={() => void getCurrentWindow().toggleMaximize()}
  >
    <span class="window-glyph"></span>
  </button>
  <button
    type="button"
    class="window-button window-button-close"
    aria-label="Close"
    title="Close"
    onclick={() => void getCurrentWindow().close()}
  >
    <Icon icon={Cancel01Icon} size={13} />
  </button>
</div>

<style>
  .window-glyph {
    display: block;
    width: 10px;
    height: 10px;
    border: 1px solid currentcolor;
  }
</style>
