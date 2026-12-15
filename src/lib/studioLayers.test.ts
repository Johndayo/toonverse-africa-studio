import { describe, expect, it } from "vitest";
import { canAddStudioLayer, MAX_STUDIO_LAYERS } from "./studioLayers";

describe("Studio layer limit", () => {
  it("allows layers up to 20 and blocks any layer beyond the maximum", () => {
    expect(MAX_STUDIO_LAYERS).toBe(20);
    expect(canAddStudioLayer(19)).toBe(true);
    expect(canAddStudioLayer(20)).toBe(false);
    expect(canAddStudioLayer(21)).toBe(false);
  });
});