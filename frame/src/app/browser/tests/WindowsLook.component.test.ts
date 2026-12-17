import { afterEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import "$styles/global.css";
import { favicons } from "$domain/favicons";
import { surface } from "$domain/surface";
import { tabs } from "$domain/tabs";
import { preferences } from "$domain/preferences";
import Shell from "../Shell.svelte";
import { paint, settle, shot, wallpaper } from "./look-bench";

const native = vi.hoisted(() => ({
  settings: {} as Record<string, string>,
  captionFrames: [] as boolean[],
  zoomed: false,
  focused: true,
}));
vi.mock("$shared/platform", () => ({ IS_MAC: false, IS_WINDOWS: true }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    isMaximized: async () => native.zoomed,
    isFocused: async () => native.focused,
    onResized: async () => () => {},
    onFocusChanged: async () => () => {},
    minimize: async () => {},
    toggleMaximize: async () => {},
    close: async () => {},
  }),
}));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    pagePermissionCardHost: async () => {},
    tabsBootstrap: async () => {},
    sidebarSetHidden: async () => {},
    sidebarPeek: async () => {},
    sidebarSetWidth: async () => {},
    sidebarResize: async () => false,
    sidebarResizeGuide: async () => true,
    settingGet: async (key: string) => native.settings[key] ?? null,
    settingSet: async () => ({ accepted: true, operation_id: null }),
    setCaptionFrame: async (drawn: boolean) => {
      native.captionFrames.push(drawn);
    },
  });
});

afterEach(() => {
  native.zoomed = false;
  native.focused = true;
  favicons.dispose();
  surface.dispose();
  tabs.dispose();
  preferences.dispose();
  document.getElementById("wallpaper")?.remove();
});

test("the band offers the restore glyph while the window is zoomed", async () => {
  await page.viewport(1100, 760);
  native.settings = { "ui.address-position": "top" };
  native.zoomed = true;
  await paint();
  const screen = await render(Shell);
  const middle = screen.container.querySelector<HTMLElement>(
    ".caption-buttons button:nth-child(2)",
  );
  expect(middle).not.toBeNull();
  // The native paint draws the restore glyph as a front square plus the back
  // square's top and right edges; a zoomed window must ask for it.
  await vi.waitFor(() => expect(middle!.querySelectorAll("path")).toHaveLength(1));
  expect(middle!.querySelectorAll("rect")).toHaveLength(1);
});

// Windows acrylic without our layer is the system's own milky frost; Mica Alt
// is near-opaque, keeping only the wallpaper's hue. The window's colour is the
// body wash in material.css.
const BACKDROPS = {
  acrylic: { light: "rgb(250 250 250 / 45%)", dark: "rgb(44 44 44 / 45%)" },
  mica: { light: "rgb(238 238 240 / 86%)", dark: "rgb(30 30 34 / 86%)" },
};

test("the top address band draws the window's own buttons", async () => {
  await page.viewport(1100, 760);
  native.settings = { "ui.address-position": "top" };
  native.captionFrames.length = 0;
  await paint();
  const screen = await render(Shell);
  const band = screen.container.querySelector<HTMLElement>(".stage-address");
  expect(band).not.toBeNull();
  const bandRect = band!.getBoundingClientRect();
  const formRect = band!.querySelector("form")!.getBoundingClientRect();
  // The frame draws the window's buttons itself, in the column the band keeps
  // clear of the field: three 44px buttons and the paint's padding, 138px.
  const buttons = [...band!.querySelectorAll<HTMLElement>(".caption-buttons button")];
  expect(buttons).toHaveLength(3);
  expect(Math.round(bandRect.height)).toBe(46);
  expect(Math.round(formRect.left - bandRect.left)).toBe(14);
  expect(Math.round(bandRect.right - formRect.right)).toBe(146);
  expect(Math.round(buttons[0]!.getBoundingClientRect().width)).toBe(44);
  // The column runs on to the window's edge, 8px past the band's own end.
  expect(Math.round(buttons[2]!.getBoundingClientRect().right - bandRect.right)).toBe(5);
  // One caption: the native one stands down while the band draws the buttons.
  await vi.waitFor(() => expect(native.captionFrames).toContain(true));
});

for (const [material, glass] of Object.entries(BACKDROPS))
  for (const theme of ["dark", "light"] as const) {
    test(`windows over ${material}, ${theme}`, async () => {
      await page.viewport(1100, 760);
      native.settings = { appearance: theme };
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.material = material;
      await paint();
      const screen = await render(Shell);
      wallpaper("violet", theme, theme === "light" ? "#ffffff" : "#0d1117", {
        glass: glass[theme],
        inset: "40px 8px 8px 256px",
      });
      await settle();
      await shot(material === "acrylic" ? `windows-${theme}` : `windows-${material}-${theme}`);
      // Windows draws its own caption buttons over the window's corner; the
      // chrome draws none of its own there.
      expect(screen.container.querySelector('[aria-label="Close"]')).toBeNull();
    });
  }
