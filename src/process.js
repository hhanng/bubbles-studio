import { W, H, emptyFrame } from './sprite.js'

/**
 * Turn a silhouette picture into a 32x24 one-bit frame.
 *   rgba: Uint8ClampedArray, w, h: its size
 * Dark, opaque pixels count as "pet"; light or transparent ones as background.
 */
export function imageToFrame(rgba, w, h, threshold = 0.5) {
  // 1. mask of dark pixels
  const mask = new Uint8Array(w * h)
  let hasAlpha = false
  for (let i = 0; i < w * h; i++) if (rgba[i * 4 + 3] < 250) { hasAlpha = true; break }
  let minX = w, minY = h, maxX = -1, maxY = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
      const on = hasAlpha ? rgba[i + 3] > 128 && lum < 200 : lum < 128
      if (on) {
        mask[y * w + x] = 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  if (maxX < 0) return emptyFrame()

  // 2. integral image so any rectangle's coverage is O(1)
  const iw = w + 1
  const integral = new Float64Array(iw * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += mask[y * w + x]
      integral[(y + 1) * iw + (x + 1)] = integral[y * iw + (x + 1)] + row
    }
  }
  const sum = (x0, y0, x1, y1) =>
    integral[y1 * iw + x1] - integral[y0 * iw + x1] - integral[y1 * iw + x0] + integral[y0 * iw + x0]

  // 3. fit the bounding box into the grid (1 px margin), keeping the aspect ratio
  const bw = maxX - minX + 1, bh = maxY - minY + 1
  const scale = Math.min((W - 2) / bw, (H - 2) / bh)
  const tw = Math.max(1, Math.round(bw * scale)), th = Math.max(1, Math.round(bh * scale))
  const ox = Math.floor((W - tw) / 2), oy = Math.floor((H - th) / 2)

  // 4. area-average each target pixel, then threshold
  const out = emptyFrame()
  for (let ty = 0; ty < th; ty++)
    for (let tx = 0; tx < tw; tx++) {
      const x0 = Math.floor(minX + (tx * bw) / tw), x1 = Math.max(x0 + 1, Math.ceil(minX + ((tx + 1) * bw) / tw))
      const y0 = Math.floor(minY + (ty * bh) / th), y1 = Math.max(y0 + 1, Math.ceil(minY + ((ty + 1) * bh) / th))
      const cov = sum(x0, y0, Math.min(x1, w), Math.min(y1, h)) / ((x1 - x0) * (y1 - y0))
      if (cov >= threshold) out[(oy + ty) * W + ox + tx] = 1
    }
  return cleanup(out)
}

/** Drop stray specks (keep blobs of 4+ pixels and the biggest one) and fill 1-pixel holes. */
export function cleanup(f) {
  const out = Uint8Array.from(f)
  const seen = new Uint8Array(W * H)
  const blobs = []
  for (let s = 0; s < W * H; s++) {
    if (!out[s] || seen[s]) continue
    const stack = [s], cells = []
    seen[s] = 1
    while (stack.length) {
      const c = stack.pop()
      cells.push(c)
      const x = c % W, y = (c / W) | 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
        const n = ny * W + nx
        if (out[n] && !seen[n]) { seen[n] = 1; stack.push(n) }
      }
    }
    blobs.push(cells)
  }
  const biggest = blobs.reduce((a, b) => (b.length > a ? b.length : a), 0)
  for (const cells of blobs) if (cells.length < 4 && cells.length !== biggest) cells.forEach((c) => (out[c] = 0))

  // a lit pixel with all four neighbours dark would be an isolated hole's mirror; here: fill dark pixels
  // whose four neighbours are all lit
  const copy = Uint8Array.from(out)
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      if (!copy[i] && copy[i - 1] && copy[i + 1] && copy[i - W] && copy[i + W]) out[i] = 1
    }
  return out
}

/** Add an eye: the lit pixel nearest to the head (right end, upper third) gets cut out. */
export function carveEye(f) {
  const out = Uint8Array.from(f)
  let best = -1, bestScore = Infinity
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!f[y * W + x]) continue
      // need a lit neighbour on every side so the eye does not break the outline
      const solid = f[y * W + x - 1] && f[y * W + x + 1] && f[(y - 1) * W + x] && f[(y + 1) * W + x]
      if (!solid) continue
      const score = (W - 1 - x) * 1.0 + y * 1.4
      if (score < bestScore) { bestScore = score; best = y * W + x }
    }
  if (best >= 0) out[best] = 0
  return out
}
