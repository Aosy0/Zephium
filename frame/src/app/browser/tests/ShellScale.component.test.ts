import "$styles/global.css";
import { afterEach, test, vi } from "vitest";
import { commands, page } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import { flushSync } from "svelte";
import { emitNativeEvent } from "$shared/testing/native-events";
import { tabFixture, revision, spaceFixture } from "$shared/testing/fixtures";
import { tabs } from "$domain/tabs";
import { surface } from "$domain/surface";
import Shell from "../Shell.svelte";

vi.mock("../WorkWorkspace.svelte", async () => await import("./StageStub.svelte"));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    tabsBootstrap: async () => {},
    pagePermissionCardHost: async () => {},
  });
});
afterEach(() => {
  surface.dispose();
  tabs.dispose();
});

/**
 * What browser chrome costs with many tabs open: first paint, full sidebar
 * snapshots (switch, title, unchanged), one-tab deltas, presentation events,
 * and scrolling the tab list. Each scenario runs on a realistic 1280x800
 * window and writes its samples to node_modules/.cache:
 *
 *   VITE_SHELL_SCALE=100,300,1000,1700 pnpm --dir frame exec vitest run \
 *     --project component src/app/browser/tests/ShellScale.component.test.ts
 *
 * The numbers are the report; scripts/perf.mjs collects them.
 */
const counts = String(import.meta.env.VITE_SHELL_SCALE ?? "")
  .split(",")
  .map(Number)
  .filter((count) => count > 0);

const samples = 40;
// The tab model lives for the whole browser page, so later cases must outrank
// earlier ones even when they open fewer tabs.
let worldEpoch = 0;
const round = (value: number, digits = 3) => Number(value.toFixed(digits));

function summarize(times: readonly number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const mean = times.reduce((sum, value) => sum + value, 0) / times.length;
  return {
    mean: round(mean),
    p50: round(at(0.5)),
    p90: round(at(0.9)),
    p95: round(at(0.95)),
    max: round(sorted.at(-1)!),
  };
}

/** A tab model that behaves like native: one monotonic revision sequence. */
function world(count: number) {
  let clock = ++worldEpoch * 10_000_000;
  let active = 0;
  const list = Array.from({ length: count }, (_, index) =>
    tabFixture({
      id: `tab-${index}`,
      projection_revision: revision(++clock),
      title: `Page ${index}`,
      url: `https://site-${index % 12}.example/${index}`,
    }),
  );
  const snapshot = () => ({
    projection_revision: revision(++clock),
    profile: { id: "profile", name: "Personal", kind: "default" as const },
    spaces: [spaceFixture("space", "Home")],
    active_space_id: "space",
    nodes: [],
    tabs: list.slice(),
    active: list[active]!.id,
    split_group: null,
  });
  return {
    base: () => snapshot(),
    switchTo: (index: number) => {
      active = index;
      return snapshot();
    },
    activeTo: (index: number) => {
      active = index;
      return { projection_revision: revision(++clock), active: list[index]!.id };
    },
    title: (index: number) => {
      list[index] = {
        ...list[index]!,
        title: `Page ${index} (${clock})`,
        projection_revision: revision(++clock),
      };
      return snapshot();
    },
    unchanged: () => snapshot(),
    changedTab: (index: number) => {
      list[index] = {
        ...list[index]!,
        title: `Page ${index} (${clock})`,
        projection_revision: revision(++clock),
      };
      return list[index]!;
    },
    presentation: (index: number) => {
      active = index;
      list[index] = {
        ...list[index]!,
        title: `Page ${index} (${clock})`,
        projection_revision: revision(++clock),
      };
      return { tab: list[index]!, active: list[index]!.id };
    },
    ids: () => list.map((tab) => tab.id),
  };
}

function measure(run: (step: number) => void, count = samples): number[] {
  const times: number[] = [];
  for (let step = 0; step < count; step++) {
    const started = performance.now();
    run(step);
    times.push(performance.now() - started);
  }
  return times;
}

// Without VITE_SHELL_SCALE one skipped case stands in, so the file still holds a test.
test.skipIf(!counts.length).each(counts.length ? counts : [100])(
  "a window of %i tabs takes snapshots and switches",
  async (count) => {
    await page.viewport(1280, 800);
    await surface.init();
    await tabs.init();

    const model = world(count);
    // Warm the model before mounting: the pre-load is measured without DOM.
    const preload = Array.from({ length: 10 }, (_, step) => model.switchTo((step + 1) % count));
    const modelPreload = model.unchanged();
    const modelPreloadMs = measure((step) => {
      emitNativeEvent("itemsChanged", preload[step]!);
      flushSync();
    }, preload.length);
    // Production delivers a JSON string through eval, so payload size and
    // parse cost belong in the chrome numbers even though this fixture skips
    // Rust's serializer.
    const wireSource = JSON.stringify(preload[0]);
    const wire = measure(() => {
      JSON.parse(wireSource);
    });

    // The shell mounts onto a settled sidebar.
    emitNativeEvent("itemsChanged", modelPreload);
    flushSync();
    const mountStarted = performance.now();
    await render(Shell);
    flushSync();
    void document.body.offsetHeight;
    const mountMs = round(performance.now() - mountStarted);
    await new Promise((done) => setTimeout(done, 1000));

    const structural = {
      rows: document.querySelectorAll("[data-zephium-tab-id]").length,
      dom: document.querySelectorAll("*").length,
    };

    // Build every sequence in the order it will be applied, so revisions and
    // object identities follow production emission.
    const activeSwitches = Array.from({ length: samples }, (_, step) =>
      model.activeTo((step + 1) % count),
    );
    const fullSwitches = Array.from({ length: samples }, (_, step) =>
      model.switchTo((step + 1) % count),
    );
    const titles = Array.from({ length: samples }, (_, step) => model.title(step % count));
    const unchanged = Array.from({ length: samples }, () => model.unchanged());
    const deltas = Array.from({ length: samples }, (_, step) => model.changedTab(step % count));
    const presents = Array.from({ length: samples }, (_, step) =>
      model.presentation((step + 1) % count),
    );

    const snapshot = (run: (step: number) => void) =>
      measure((step) => {
        run(step);
        flushSync();
        // The native frame waits on layout, not only the JavaScript turn.
        void document.body.offsetHeight;
      });

    const switchTimes = snapshot((step) =>
      emitNativeEvent("activeTabChanged", activeSwitches[step]!),
    );
    const fullSwitchTimes = snapshot((step) =>
      emitNativeEvent("itemsChanged", fullSwitches[step]!),
    );
    const titleTimes = snapshot((step) => emitNativeEvent("itemsChanged", titles[step]!));
    const unchangedTimes = snapshot((step) => emitNativeEvent("itemsChanged", unchanged[step]!));
    const deltaTimes = snapshot((step) => emitNativeEvent("tabChanged", deltas[step]!));
    const presentTimes = snapshot((step) => emitNativeEvent("presentationTab", presents[step]!));

    // The next frame after a switch: the cost the person actually perceives.
    const frames: number[] = [];
    for (let step = 0; step < samples; step++) {
      const started = performance.now();
      emitNativeEvent("activeTabChanged", model.activeTo((step + 1) % count));
      flushSync();
      await new Promise((done) => requestAnimationFrame(() => done(null)));
      frames.push(performance.now() - started);
    }

    // Scrolling the long tab list, at the same revision of the tab model.
    const row = document.querySelector<HTMLElement>("[data-zephium-tab-id]");
    let scroller: HTMLElement | null = row?.parentElement ?? null;
    while (scroller) {
      const style = getComputedStyle(scroller);
      if (
        /(auto|scroll|overlay)/.test(style.overflowY) &&
        scroller.scrollHeight > scroller.clientHeight
      )
        break;
      scroller = scroller.parentElement;
    }
    const scrollTimes = scroller
      ? measure((step) => {
          const max = Math.max(1, scroller!.scrollHeight - scroller!.clientHeight);
          scroller!.scrollTop = (max * ((step % 20) + 1)) / 21;
          scroller!.dispatchEvent(new Event("scroll"));
          flushSync();
          void scroller!.scrollHeight;
        }, samples)
      : [];
    if (scroller) scroller.scrollTop = 0;

    const result = {
      suite: "shell",
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      count,
      structural,
      wireBytes: wireSource.length,
      timings: {
        modelPreloadMs: summarize(modelPreloadMs),
        mountMs,
        wire: summarize(wire),
        switch: summarize(switchTimes),
        fullSnapshotSwitch: summarize(fullSwitchTimes),
        switchFrame: summarize(frames),
        title: summarize(titleTimes),
        unchanged: summarize(unchangedTimes),
        tabDelta: summarize(deltaTimes),
        presentation: summarize(presentTimes),
        scroll: scrollTimes.length ? summarize(scrollTimes) : null,
      },
    };
    console.warn("zephium-perf-shell", JSON.stringify(result));
    await commands.writeFile(
      `./node_modules/.cache/zephium-perf-shell-${count}.json`,
      JSON.stringify(result, null, 2),
    );
  },
  180_000,
);
