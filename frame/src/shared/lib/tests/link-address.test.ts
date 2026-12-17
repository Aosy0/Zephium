import { describe, expect, it } from "vitest";
import { parseLinkAddress } from "../link-address";

describe("parseLinkAddress", () => {
  it("keeps supported web and mail addresses", () => {
    expect(parseLinkAddress("example.com:8443/path")?.href).toBe("https://example.com:8443/path");
    expect(parseLinkAddress("http://localhost:3000")?.url.protocol).toBe("http:");
    expect(parseLinkAddress("mailto:reader@example.com")?.href).toBe("mailto:reader@example.com");
  });

  it.each(["javascript:alert(1)", "file:///etc/passwd", "data:text/html,hello", "about:blank"])(
    "rejects unsupported scheme %s",
    (address) => {
      expect(parseLinkAddress(address)).toBeNull();
    },
  );
});
