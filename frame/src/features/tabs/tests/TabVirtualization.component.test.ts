import { afterEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import { flushSync } from "svelte";
import "$styles/global.css";
import type { ItemsState, SidebarNodeView, TabView } from "$shared/ipc/bindings";
import { emitNativeEvent } from "$shared/testing/native-events";
import { revision, spaceFixture, tabFixture } from "$shared/testing/fixtures";
import { tabs } from "$domain/tabs";
import TabList from "../components/TabList.svelte";
import { sidebarTree } from "../lib/sidebar-model";

vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({ tabsBootstrap: async () => {} });
});

afterEach(() => {
  tabs.dispose();
  vi.clearAllMocks();
});

let sequence = 2000;

async function list(count: number, active: string) {
  await page.viewport(300, 500);
  await tabs.init();
  const all: TabView[] = Array.from({ length: count }, (_, index) =>
    tabFixture({
      id: `tab-${index}`,
      title: `Tab ${index}`,
      url: `https://example.com/${index}`,
    }),
  ).map((tab) => ({ ...tab, projection_revision: revision(++sequence) }));
  const nodes: SidebarNodeView[] = all.map((tab) => ({
    id: tab.id,
    parent_id: null,
    section: "today",
    kind: { type: "tab", tab_id: tab.id },
  }));
  let snapshot: ItemsState = {
    projection_revision: revision(++sequence),
    profile: null,
    spaces: [spaceFixture("home", "Home")],
    active_space_id: "home",
    nodes,
    tabs: all,
    active,
    split_group: null,
  };
  flushSync(() => emitNativeEvent("itemsChanged", snapshot));
  const tree = sidebarTree(nodes, all);
  const screen = await render(TabList, {
    entries: tree.today,
    section: "today",
    label: "Open tabs",
    splitting: false,
    onSelect: () => {},
  });
  const row = (id: string) =>
    screen.container.querySelector<HTMLElement>(`[data-zephium-tab-id="${id}"]`);
  const setActive = (id: string) => {
    snapshot = { ...snapshot, projection_revision: revision(++sequence), active: id };
    flushSync(() => emitNativeEvent("itemsChanged", snapshot));
  };
  return { screen, row, setActive, first: "tab-0", last: `tab-${count - 1}` };
}

test("the active row stays rendered at its real position outside the virtual window", async () => {
  const { screen, row, setActive, first, last } = await list(120, "tab-0");
  expect(row(last)).toBeNull();
  expect(screen.container.querySelectorAll(".browse-tab").length).toBeLessThan(80);

  setActive(last);

  const pinned = row(last)!;
  expect(pinned).not.toBeNull();
  expect(screen.container.querySelectorAll(`[data-zephium-tab-id="${last}"]`)).toHaveLength(1);
  expect(pinned.classList.contains("virtual-pin")).toBe(true);
  expect(pinned.style.getPropertyValue("--virtual-row")).toBe("119");
  expect(pinned.dataset.zephiumTabUrl).toBe("https://example.com/119");
  expect(pinned.querySelector("[data-zephium-tab-label]")?.textContent).toBe("Tab 119");
  expect(pinned.dataset.selected).toBe("true");
  expect(row(first)).not.toBeNull();
});
