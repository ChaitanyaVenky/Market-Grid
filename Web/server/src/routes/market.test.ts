import { describe, it, expect } from "vitest";
import { marketParam } from "./market.js";

describe("marketParam India-first defaults", () => {
  it("defaults to India ('in') when market query is missing or invalid", () => {
    expect(marketParam({ query: {} })).toBe("in");
    expect(marketParam({ query: { market: "unknown" } })).toBe("in");
  });

  it("supports explicit India, US, and EU markets on demand", () => {
    expect(marketParam({ query: { market: "in" } })).toBe("in");
    expect(marketParam({ query: { market: "us" } })).toBe("us");
    expect(marketParam({ query: { market: "eu" } })).toBe("eu");
  });
});
