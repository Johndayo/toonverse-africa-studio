import { describe, it, expect } from "vitest";
import { floodFill } from "./floodFill";

const img = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4), colorSpace: "srgb" }) as ImageData;

describe("paint bucket", () => {
  it("fills only inside a closed shape", () => {
    const src = img(5, 5);
    // border ring at x/y = 0 and 4 drawn black opaque
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++)
      if (x === 0 || y === 0 || x === 4 || y === 4) src.data[(y * 5 + x) * 4 + 3] = 255;
    const out = img(5, 5);
    floodFill(src, out, 2, 2, [255, 0, 0, 255]);
    expect(out.data[(2 * 5 + 2) * 4]).toBe(255);
    expect(out.data[0]).toBe(0);
  });
});
