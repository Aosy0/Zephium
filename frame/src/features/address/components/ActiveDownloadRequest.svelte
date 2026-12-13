<script lang="ts">
  import { tabs } from "$domain/tabs";

  // A download waiting for its answer, shown in the sidebar column: with the
  // address field above the page, the card under the field would fall under
  // the native page view, so the top field leaves this request to here.
  let pageRequest = $derived(tabs.activeTab()?.page_request ?? null);
  let serial = $derived(tabs.activeTab()?.page_request_serial ?? 0);
  let download = $derived(pageRequest?.kind === "download" ? pageRequest : null);

  // Fetched on first need like the field's own card, not at startup.
  let RequestCard = $state.raw<typeof import("./PageRequestCard.svelte").default | null>(null);
  $effect(() => {
    if (download && RequestCard === null)
      void import("./PageRequestCard.svelte").then(
        (module) => (RequestCard = module.default),
        () => {},
      );
  });
</script>

{#if download && RequestCard}
  <div class="px-3 pb-2">
    {#key `${tabs.activeId()}:${serial}:${JSON.stringify(download)}`}
      <RequestCard tab={tabs.activeId()!} {serial} request={download} />
    {/key}
  </div>
{/if}
