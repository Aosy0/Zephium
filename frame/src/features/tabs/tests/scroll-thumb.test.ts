import { describe, expect, it } from "vitest";
import { MIN_THUMB, thumbMark } from "../lib/scroll-thumb";

describe("the tab list's thumb", () => {
  it("keeps the ratio's length while the list is short enough for it", () => {
    expect(thumbMark({ top: 0, height: 600, content: 6_000 })).toEqual({ length: 60, offset: 0 });
  });

  it("keeps a floor under the length however long the list gets", () => {
    expect(thumbMark({ top: 0, height: 600, content: 60_000 })).toEqual({
      length: MIN_THUMB,
      offset: 0,
    });
    expect(thumbMark({ top: 29_700, height: 600, content: 60_000 })).toEqual({
      length: MIN_THUMB,
      offset: 280,
    });
    expect(thumbMark({ top: 59_400, height: 600, content: 60_000 })).toEqual({
      length: MIN_THUMB,
      offset: 560,
    });
  });

  it("draws nothing when the list already fits", () => {
    expect(thumbMark({ top: 0, height: 600, content: 600 })).toBeNull();
    expect(thumbMark({ top: 0, height: 0, content: 600 })).toBeNull();
  });
});
