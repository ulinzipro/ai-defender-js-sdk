import { describe, it, expect } from "vitest";
import { Client } from "../src/client";

describe("Client", () => {
  it("throws if apiKey is missing", () => {
    expect(() => new Client()).toThrow("apiKey is required");
  });

  it("accepts apiKey from options", () => {
    const c = new Client({ apiKey: "aiagt_test_12345" });
    expect(c).toBeDefined();
  });
});