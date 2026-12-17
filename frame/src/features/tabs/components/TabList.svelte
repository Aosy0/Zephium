<script lang="ts">
  import * as tabDrag from "$session/tab-drag.svelte";
  import { SvelteSet } from "svelte/reactivity";
  import type { SidebarSectionView, TabView } from "$shared/ipc/bindings";
  import { tabs } from "$domain/tabs";
  import { preferences } from "$domain/preferences";
  import type { Snippet } from "svelte";
  import type { TabTileProps } from "../lib/tab-tile";
  import FolderRow from "./FolderRow.svelte";
  import {
    sidebarDisplayUnits,
    collapsedSidebarUnits,
    type SidebarEntry,
  } from "../lib/sidebar-model";
  import SplitGroupRow from "./SplitGroupRow.svelte";
  import TabRow from "./TabRow.svelte";
  import { untrack } from "svelte";
  import { ListMotion } from "$shared/lib/list-motion";
  import { RowDrag } from "$session/row-drag.svelte";
  import { favicons } from "$domain/favicons";
  import DragMark from "$shared/ui/DragMark";
  import { IS_MAC } from "$shared/platform";
  import type { TabSelection } from "../lib/tab-selection.svelte";
  import { isSelectionModifier } from "../lib/tab-selection";
  import { revealTab } from "../lib/reveal-tab";
  import { VirtualRows } from "../lib/virtual-rows.svelte";

  let {
    entries,
    section,
    variant = "list",
    essentialTile,
    label,
    splitting,
    cascadeFrom = 0,
    columns,
    onSelect,
    selection,
    rangeOrder,
    onVisibleOrder,
    selectionEscapeBlocked = false,
    scroller,
  }: {
    /** Lay the tiles out in rows of this many even columns, filling upwards. */
    columns?: number;
    selection?: TabSelection;
    rangeOrder?: readonly string[];
    onVisibleOrder?: (order: string[]) => void;
    selectionEscapeBlocked?: boolean;
    /** Where this list's first row falls in the launch cascade. */
    cascadeFrom?: number;
    entries: SidebarEntry[];
    section: SidebarSectionView;
    variant?: "list" | "essentials";
    essentialTile?: Snippet<[TabTileProps]>;
    /** The scroll parent, when this is a sidebar list sharing one scroller. */
    scroller?: HTMLElement;
    label: string;
    splitting: boolean;
    onSelect: (id: string) => void;
  } = $props();

  type DisplayUnit = ReturnType<typeof sidebarDisplayUnits>[number];
  let displayUnits = $derived(sidebarDisplayUnits(section, entries, tabs.splitGroup()));
  const folded = new SvelteSet<string>();
  const noHidden = new Set<string>();
  let hiddenUnits = $derived(
    folded.size === 0 ? noHidden : collapsedSidebarUnits(displayUnits, folded, tabs.activeId()),
  );
  const visibleUnits = $derived(
    displayUnits.flatMap((unit, index) => (hiddenUnits.has(unit.key) ? [] : [{ unit, index }])),
  );

  const selectable = $derived(selection !== undefined && variant === "list" && !splitting);
  const selectedIds = $derived(selectable ? (selection?.value.ids ?? []) : []);
  const visibleOrder = $derived(
    visibleUnits.flatMap(({ unit }) => {
      if (unit.kind === "folder") return [];
      return unit.kind === "split" ? unit.tabs.map((entry) => entry.tab.id) : [unit.tab.id];
    }),
  );
  $effect(() => {
    onVisibleOrder?.(visibleOrder);
  });
  $effect(() => {
    const current = selection;
    if (!current) return;
    const scope = JSON.stringify([tabs.profile()?.id, tabs.activeSpaceId()]);
    // Every sidebar tab list receives a selection; avoid scanning the tab
    // model until there is actually a range to reconcile.
    if (current.value.ids.length === 0) {
      untrack(() => current.bind(scope));
      return;
    }
    const order = new Set(rangeOrder ?? visibleOrder);
    const ids = tabs.tabs().flatMap((tab) => (order.has(tab.id) ? [tab.id] : []));
    const split = splitting;
    untrack(() => {
      current.reconcile(scope, ids);
      if (split) current.clear();
    });
  });

  function escape(event: KeyboardEvent) {
    if (
      !selection ||
      selectionEscapeBlocked ||
      event.defaultPrevented ||
      event.key !== "Escape" ||
      event.isComposing ||
      event.keyCode === 229
    )
      return;
    const selected = selection.value.ids.length > 0;
    if (!selected && !list?.contains(document.activeElement)) return;
    selection.clear();
    if (selected) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  const modified = (event: MouseEvent) => selectable && isSelectionModifier(event, IS_MAC);

  const drag = new RowDrag({
    list: () => list,
    region: () => list?.closest<HTMLElement>("[data-tabs-drop]") ?? undefined,
    // Only open tabs reorder in place; native places anything dropped in
    // this list among them.
    reorder: () => (variant === "list" && section === "today" ? { essential: false } : null),
    drop: ({ id, x, y, over, before, page }) => {
      // A split's tabs share one row, so they never reorder in place; let go
      // anywhere in the sidebar and the tab leaves its split for there.
      // A tab that cannot be kept goes back where it was.
      if (over?.closest("[data-essentials-drop]") && !tabDrag.keepable(id)) return;
      if (tabs.inSplit(id) && over?.closest("[data-essentials-drop], [data-tabs-drop]")) {
        const essential = !!over.closest("[data-essentials-drop]");
        void tabDrag.leaveSplit(id, { essential, before });
        return;
      }
      if (over?.closest("[data-essentials-drop]")) {
        void tabDrag.move(id, true, before);
        return;
      }
      // Dropped among the open tabs from anywhere else: it joins them there.
      // Dropping onto a row does not pair the two; that is Split View's job,
      // from the menu or by dropping onto the page.
      if (over?.closest("[data-tabs-drop]") && section !== "today") {
        void tabDrag.move(id, false, before);
        return;
      }
      if (page) tabs.dropTab(id, x, y);
    },
  });
  const handlePointerDown = (event: PointerEvent, tab: TabView) => {
    if (drag.isForeignPointer(event.pointerId)) return;
    if (event.button === 0 && modified(event)) {
      drag.abandon();
      drag.swallowClick();
      return;
    }
    drag.down(event, tab.id);
  };
  const handlePointerMove = (event: PointerEvent) => drag.move(event);
  const handlePointerUp = (event: PointerEvent) => drag.up(event);
  const handlePointerCancel = (event: PointerEvent) => drag.cancel(event);

  // Motion follows the list's shape, not its content: a title or a loading
  // state changing moves nothing, so only a change of order or membership
  // is measured at all.
  let list = $state<HTMLUListElement>();
  const virtual = new VirtualRows({
    count: () => (variant === "list" ? visibleUnits.length : 0),
    scroller: () => scroller,
    list: () => list,
  });
  const renderedUnits = $derived(
    variant === "list" ? visibleUnits.slice(virtual.start, virtual.end) : visibleUnits,
  );
  const activeId = $derived(tabs.activeId());
  const activeVisibleIndex = $derived.by(() => {
    if (variant !== "list" || activeId === null) return -1;
    return visibleUnits.findIndex(({ unit }) =>
      unit.kind === "tab"
        ? unit.tab.id === activeId
        : unit.kind === "split"
          ? unit.tabs.some((entry) => entry.tab.id === activeId)
          : false,
    );
  });
  const pinnedPosition = $derived(
    activeVisibleIndex >= 0 &&
      (activeVisibleIndex < virtual.start || activeVisibleIndex >= virtual.end)
      ? activeVisibleIndex
      : -1,
  );
  $effect(() => virtual.wire());
  let shownActive: string | null = null;
  $effect(() => {
    const id = tabs.activeId();
    const follow = preferences.value("tabs.auto-scroll") === "true";
    if (!follow || id === null || id === shownActive) {
      shownActive = id;
      return;
    }
    shownActive = id;
    if (variant !== "list" || !scroller) return;
    untrack(() => {
      if (!revealTab(scroller, id) && activeVisibleIndex >= 0) virtual.reveal(activeVisibleIndex);
    });
  });
  const motion = new ListMotion({ enter: () => (variant === "essentials" ? "grow" : "rise") });
  let shape = $derived(
    `${displayUnits.map((unit) => unit.key).join(" ")}|${[...hiddenUnits].join(" ")}`,
  );
  $effect.pre(() => {
    void shape;
    untrack(() => {
      motion.capture(list);
      // A drop's rows are held where they were drawn until the reordered
      // list arrives; the capture above has just recorded exactly that, so
      // the list's own motion lands them from there.
      drag.landed();
    });
  });
  $effect(() => {
    void shape;
    untrack(() => motion.play(list));
  });
  $effect(() => () => drag.abandon());

  function toggleFolder(key: string) {
    if (folded.has(key)) folded.delete(key);
    else folded.add(key);
  }

  function handleContextMenu(event: MouseEvent, tab: TabView) {
    // A DOM menu cannot reach past the chrome WebView, so the tab menu is a
    // real native popup owned by Rust.
    event.preventDefault();
    drag.abandon();
    tabs.openTabMenu(tab.id, event.clientX, event.clientY);
  }

  function select(id: string, event?: MouseEvent) {
    if (selection && event && modified(event)) {
      drag.swallowClick();
      const order = rangeOrder ?? visibleOrder;
      const active = tabs.activeId();
      if (event.shiftKey) selection.range(id, active, order);
      else selection.toggle(id, active !== null && order.includes(active) ? active : null);
      return;
    }
    if (drag.swallowClick()) return;
    selection?.plain(id);
    onSelect(id);
  }

  // A folded folder still shows as open while one of its own rows is shown;
  // only its subtree is looked at, which ends at the next row as shallow.
  function showsChild(position: number, depth: number): boolean {
    for (let next = position + 1; next < displayUnits.length; next++) {
      const child = displayUnits[next]!;
      if (child.depth <= depth) return false;
      if (!hiddenUnits.has(child.key)) return true;
    }
    return false;
  }
</script>

<!--
  Mounted even when empty, and hidden instead: the first site kept, or the
  first tab opened, is an arrival the list has to be present to see.
-->
<svelte:window onkeydown={escape} />

<nav
  class={["tab-list", variant === "essentials" && "tab-list-flush"]}
  aria-label={label}
  hidden={entries.length === 0}
  data-close-buttons={preferences.value("tabs.close-button")}
  data-tab-list-background={variant === "list" || undefined}
>
  {#snippet sidebarRow(unit: DisplayUnit, index: number, virtualPosition: number | undefined)}
    {#if unit.kind === "folder"}
      <FolderRow
        motionKey={unit.key}
        expanded={!folded.has(unit.key) || showsChild(index, unit.depth)}
        ontoggle={() => toggleFolder(unit.key)}
        name={unit.node.kind.name}
        depth={unit.depth}
        class={variant === "essentials" ? "col-span-full" : ""}
      />
    {:else if unit.kind === "split"}
      <SplitGroupRow
        motionKey={unit.key}
        virtualRow={virtualPosition}
        tabs={unit.tabs.map((entry) => entry.tab)}
        activeId={tabs.activeId()}
        {selectedIds}
        {splitting}
        closable={section === "today"}
        class={variant === "essentials" ? "col-span-full" : ""}
        onSelect={select}
        onClose={tabs.close}
        onContextMenu={handleContextMenu}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      />
    {:else if variant === "essentials" && unit.depth === 0 && essentialTile}
      {@render essentialTile({
        tab: unit.tab,
        active: unit.tab.id === tabs.activeId(),
        splitCandidate: splitting && unit.tab.id !== tabs.activeId(),
        onSelect: select,
        onContextMenu: handleContextMenu,
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel,
      })}
    {:else}
      <TabRow
        cascade={cascadeFrom + index}
        virtualRow={virtualPosition}
        tab={unit.tab}
        active={unit.tab.id === tabs.activeId()}
        selected={selectedIds.includes(unit.tab.id)}
        multiSelecting={selectedIds.length >= 2}
        depth={unit.depth}
        closable={section === "today" && !tabs.loneNewTab(unit.tab.id)}
        class={variant === "essentials" ? "col-span-full" : ""}
        splitCandidate={splitting && unit.tab.id !== tabs.activeId()}
        onSelect={select}
        onClose={tabs.close}
        onContextMenu={handleContextMenu}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      />
    {/if}
  {/snippet}

  <ul
    bind:this={list}
    class:flex={variant === "list"}
    class:dock-row={variant === "essentials" && columns === undefined}
    class:dock-stack={variant === "essentials" && columns !== undefined}
    style:--dock-columns={columns}
    class:flex-col={variant === "list"}
    class:tab-list-rows={variant === "list"}
    data-tab-list-background={variant === "list" || undefined}
    role="list"
    style:padding-top={variant === "list" ? virtual.padTop : undefined}
    style:padding-bottom={variant === "list" ? virtual.padBottom : undefined}
  >
    {#each renderedUnits as { unit, index } (unit.key)}
      {@render sidebarRow(unit, index, undefined)}
    {/each}
    {#if pinnedPosition >= 0}
      {@render sidebarRow(
        visibleUnits[pinnedPosition]!.unit,
        visibleUnits[pinnedPosition]!.index,
        pinnedPosition,
      )}
    {/if}
  </ul>
</nav>

{#if drag.ghost !== null}{@const held = tabs
    .tabs()
    .find((tab) => tab.id === drag.ghost?.id)}<DragMark
    x={drag.ghost.x}
    y={drag.ghost.y}
    image={favicons.image(held?.icon)}
    tone={favicons.tone(held?.icon)}
    title={held?.title}
  />{/if}

<style>
  .tab-list {
    padding-inline: var(--sidebar-inset);
    padding-block: 2px;
  }

  /* The dock owns the band's inset, so its site row adds none of its own. */
  .tab-list-flush {
    padding: 0;
  }

  /* The row beside the shelf: its sites share its width, so one alone
     fills it. The caller hands it only as many as fit. */
  .dock-row {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: var(--dock-gap);
  }

  /* Rows over the shelf's row: even columns, and wrapping upwards, so a row
     that is not yet full sits on top as a ragged edge rather than leaving a
     hole in the middle of the stack. */
  .dock-stack {
    display: flex;
    flex-wrap: wrap-reverse;
    gap: var(--dock-gap);
  }

  .dock-stack > :global(li) {
    flex: 0 0 calc((100% - (var(--dock-columns) - 1) * var(--dock-gap)) / var(--dock-columns));
  }

  /* One pixel between rows read as a stack of stripes rather than a list. */
  .tab-list-rows {
    position: relative;
    gap: var(--sidebar-row-gap);
  }
</style>
