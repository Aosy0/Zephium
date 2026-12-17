<script lang="ts">
  import AddressField from "../components/AddressField.svelte";
  import ActivePageRequest from "../components/ActivePageRequest.svelte";

  let {
    compact = false,
    sidebarVisible = true,
    requestInSidebar = false,
  }: { compact?: boolean; sidebarVisible?: boolean; requestInSidebar?: boolean } = $props();
</script>

<AddressField {compact} {sidebarVisible} {requestInSidebar}>
  {#snippet trailing(page)}
    <output data-trailing>{JSON.stringify(page)}</output>
  {/snippet}
</AddressField>
{#if requestInSidebar}<ActivePageRequest />{/if}
