import { describe, expect, it } from "vitest";
import { scrollTopFor } from "../lib/reveal-tab";

describe("revealing a tab", () => {
  const view = { scrollTop: 400, top: 100, bottom: 500 };

  it("scrolls up to a row above the view", () => {
    expect(scrollTopFor(view, { top: 20, bottom: 60 })).toBe(320);
  });

  it("scrolls down to a row below the view", () => {
    expect(scrollTopFor(view, { top: 520, bottom: 560 })).toBe(460);
  });

  it("leaves a row already in view alone", () => {
    expect(scrollTopFor(view, { top: 120, bottom: 160 })).toBeNull();
  });
});
