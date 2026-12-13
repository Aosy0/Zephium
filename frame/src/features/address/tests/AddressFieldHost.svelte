<script lang="ts">
  import AddressField from "../components/AddressField.svelte";
  import ActiveDownloadRequest from "../components/ActiveDownloadRequest.svelte";

  let {
    compact = false,
    downloadInSidebar = false,
  }: { compact?: boolean; downloadInSidebar?: boolean } = $props();
</script>

<AddressField {compact} {downloadInSidebar}>
  {#snippet trailing(page)}
    <output data-trailing>{JSON.stringify(page)}</output>
  {/snippet}
</AddressField>
{#if downloadInSidebar}<ActiveDownloadRequest />{/if}
