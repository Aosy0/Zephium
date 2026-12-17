<script lang="ts">
  import { tabs } from "$domain/tabs";

  // The active page's unanswered request, shown in the sidebar column: with
  // the address field above the page, a card under the field would fall under
  // the native page view and overflow the fixed-height band.
  let pageRequest = $derived(tabs.activeTab()?.page_request ?? null);
  let serial = $derived(tabs.activeTab()?.page_request_serial ?? 0);

  // Fetched on first need like the field's own card, not at startup.
  let RequestCard = $state.raw<typeof import("./PageRequestCard.svelte").default | null>(null);
  $effect(() => {
    if (pageRequest && RequestCard === null)
      void import("./PageRequestCard.svelte").then(
        (module) => (RequestCard = module.default),
        () => {},
      );
  });
</script>

{#if pageRequest && RequestCard}
  <div class="px-3 pb-2">
    {#key `${tabs.activeId()}:${serial}:${JSON.stringify(pageRequest)}`}
      <RequestCard tab={tabs.activeId()!} {serial} request={pageRequest} />
    {/key}
  </div>
{/if}
