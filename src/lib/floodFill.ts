/** Scanline flood fill. Reads boundaries from `source`, writes fill into `target` (same size). */
export function floodFill(
  source: ImageData, target: ImageData, x: number, y: number,
  rgba: [number, number, number, number], tolerance = 32,
) {
  const { width: w, height: h, data: src } = source;
  const out = target.data;
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const i0 = (y * w + x) * 4;
  const sr = src[i0], sg = src[i0 + 1], sb = src[i0 + 2], sa = src[i0 + 3];
  const seen = new Uint8Array(w * h);
  const match = (p: number) => {
    const i = p * 4;
    return Math.abs(src[i] - sr) + Math.abs(src[i + 1] - sg) + Math.abs(src[i + 2] - sb) + Math.abs(src[i + 3] - sa) <= tolerance;
  };
  const stack = [y * w + x];
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p] || !match(p)) continue;
    let l = p, r = p; const row = Math.floor(p / w) * w;
    while (l > row && !seen[l - 1] && match(l - 1)) l--;
    while (r < row + w - 1 && !seen[r + 1] && match(r + 1)) r++;
    for (let q = l; q <= r; q++) {
      seen[q] = 1; const i = q * 4;
      out[i] = rgba[0]; out[i + 1] = rgba[1]; out[i + 2] = rgba[2]; out[i + 3] = rgba[3];
      if (q - w >= 0 && !seen[q - w]) stack.push(q - w);
      if (q + w < w * h && !seen[q + w]) stack.push(q + w);
    }
  }
}

export function hexToRgba(hex: string): [number, number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}
