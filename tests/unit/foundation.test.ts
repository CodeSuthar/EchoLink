import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROTOCOL_VERSION,
  DEFAULT_USER_AGENT,
  LIBRARY_DESCRIPTION,
  LIBRARY_NAME,
  LIBRARY_VERSION,
} from "../../src/index.ts";

describe("EchoLink Foundation", () => {
  it("should export correct library metadata", () => {
    expect(LIBRARY_NAME).toBe("EchoLink");
    expect(LIBRARY_VERSION).toBe("1.1.0");
    expect(LIBRARY_DESCRIPTION.length).toBeGreaterThan(0);
  });

  it("should define protocol defaults", () => {
    expect(DEFAULT_PROTOCOL_VERSION).toBe("v4");
    expect(DEFAULT_USER_AGENT).toContain("EchoLink/1.1.0");
  });
});
